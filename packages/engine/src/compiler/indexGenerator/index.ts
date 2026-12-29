import { FunctionQueryNode, QMapIndex, QueryNode, QueryType } from "../query.types"

export interface Usage {
  /** fields of the input that the definitions need */
  index: QMapIndex
  /** functions whose result is used */
  functions: Set<FunctionQueryNode>
}

/** without prototype, otherwise a field named __proto__ would write in Object.prototype */
function createMap<T>(): { [key: string]: T } {
  return Object.create(null)
}

function createIndex(): QMapIndex {
  return { index: createMap() }
}

const everything: QMapIndex = { ...createIndex(), all: true }

const isVisible = (node: QueryNode) => node.type !== QueryType.HIDE

function hasFunction(node: QueryNode, functions: Set<FunctionQueryNode>): boolean {
  const children = [...node["definitions"] ?? [], ...node["args"] ?? [], ...node["node"] ? [node["node"]] : []]
  return functions.has(node as FunctionQueryNode) || children.some(child => hasFunction(child, functions))
}

function getField(index: QMapIndex, keys: string[]): QMapIndex {
  return keys.reduce((parent, key) => parent.index[key] ??= createIndex(), index)
}

function addIndex(target: QMapIndex, source: QMapIndex) {
  for (const name in source.index) {
    addIndex(getField(target, [name]), source.index[name])
  }

  if (!source.all) {
    return
  }

  // a field isn't needed only if everyone excludes it
  const exclude = createMap<boolean>()
  for (const name in source.exclude) {
    const field = target.index[name]
    const isComplete = field?.all && !field.exclude

    if (!isComplete && (!target.all || target.exclude?.[name])) {
      exclude[name] = true
    }
  }

  target.all = true
  target.exclude = Object.keys(exclude).length > 0 ? exclude : undefined
}

/** removes a field of the index and returns it */
function takeField(index: QMapIndex, name: string): QMapIndex | undefined {
  const field = index.all && !index.exclude?.[name] ? everything : index.index[name]
  delete index.index[name]

  if (index.all) {
    index.exclude ??= createMap()
    index.exclude[name] = true
  }

  return field
}

/**
 * Goes from the last definition to the first, with the fields of the result that are still needed:
 * a definition is useless if nobody needs its field, or if a later one replaces it.
 */
class UsageReader {
  readonly input = createIndex()
  readonly functions = new Set<FunctionQueryNode>()
  /** what "&." reads, it's the result inside of "%{}" */
  private global = this.input
  private result: QMapIndex | undefined

  /** @param executed functions that will be executed, even in a useless definition */
  constructor(private keepUseless: boolean, private executed: Set<FunctionQueryNode>) { }

  readBlock(nodes: QueryNode[], output: QMapIndex, input: QMapIndex) {
    // without definitions the result is the input
    if (!nodes.some(isVisible)) {
      addIndex(input, output)
      return
    }

    nodes = nodes.flatMap(node => node.type === QueryType.SPREAD ? node.node.definitions : [node])

    const needed = createIndex()
    addIndex(needed, output)
    this.result ??= needed

    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i]

      if (node.type === QueryType.ALL) {
        // the previous fields are still needed, because the input could not have them
        addIndex(input, needed)
      } else if (node.type === QueryType.EXCLUDE) {
        takeField(needed, node.name)
      } else if (node.type !== QueryType.HIDE) {
        const field = takeField(needed, node["alias"] ?? node["name"])

        if (field || this.keepUseless || this.executed.size > 0 && hasFunction(node, this.executed)) {
          this.readValue(node, field ?? everything, input, needed)
        }
      }
    }
  }

  private readValue(node: QueryNode, output: QMapIndex, input: QMapIndex, result: QMapIndex) {
    switch (node.type) {
    case QueryType.SELECT:
      return this.readField(node, output, getField(input, [node.name]))
    case QueryType.ACCESS:
      return this.readField(node, output, getField(input, node.keys))
    case QueryType.GLOBAL_ACCESS:
      return this.readField(node, output, getField(this.global, node.keys))
    case QueryType.NEW_OBJECT:
      return this.readBlock(node.definitions, output, input)
    case QueryType.RENAME:
      return this.readValue(node.node, output, input, result)
    case QueryType.FUNCTION:
      this.functions.add(node)
      // it reads what the function returns, but "&." still reads the input
      this.readBlock(node.definitions, output, createIndex())
      return node.args.forEach(arg => this.readValue(arg, everything, input, result))
    case QueryType.ON_RESULT: {
      const global = this.global
      this.global = this.result as QMapIndex
      this.readValue(node.node, output, result, result)
      this.global = global
    }
    }
  }

  private readField(node: { definitions: QueryNode[], indexDefinitions: QueryNode[] }, output: QMapIndex, field: QMapIndex) {
    return node.indexDefinitions.some(isVisible)
      ? this.readBlock(node.indexDefinitions, everything, field)
      : this.readBlock(node.definitions, output, field)
  }
}

/**
 * @param output fields of the result that are needed, all by default
 * @param keepUseless the client query always executes all its definitions
 */
export function getUsage(definitions: QueryNode[], output = everything, keepUseless = false): Usage {
  let functions = new Set<FunctionQueryNode>()

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const reader = new UsageReader(keepUseless, functions)
    reader.readBlock(definitions, output, reader.input)

    // the spreads share the functions, so one can be useful in a place and useless in another
    if (keepUseless || reader.functions.size === functions.size) {
      return { index: reader.input, functions: reader.functions }
    }

    functions = reader.functions
  }
}
