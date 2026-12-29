import { QueryNode, QueryType } from "@qmap/compiler"
import { Nullable } from "@qmap/utils/types"
import { QMapQuery } from "../types"

/** The fields that an object can have. An undefined one can have any field */
export interface Shape {
  fields: Map<string, Shape | undefined>
  /** it has "..." of something that can have any field */
  open: boolean
}

type MaybeShape = Shape | undefined

interface Value {
  shape?: Shape
  exists: boolean
}

const hasField = (shape: MaybeShape, name: string) => !shape || shape.open || shape.fields.has(name)

function copyAll(target: Shape, source: MaybeShape) {
  if (!source || source.open) {
    // the source could replace any of the previous fields
    target.open = true
    target.fields.forEach((_, name) => target.fields.set(name, undefined))
  }

  source?.fields.forEach((field, name) => target.fields.set(name, field))
}

/** Compares a query with the fields that its input can have, without the data */
class FieldChecker {
  readonly unknown = new Set<string>()
  private result: MaybeShape

  /**
   * @param global what "&." reads, it's the result inside of "%{}"
   * @param omitUnknown the result doesn't have the unknown fields, so the next query can't use them
   */
  constructor(private global: MaybeShape, private omitUnknown = false) { }

  readBlock(nodes: QueryNode[], input: MaybeShape, path: string[]): MaybeShape {
    nodes = nodes
      .flatMap(node => node.type === QueryType.SPREAD ? node.node.definitions : [node])
      .filter(node => node.type !== QueryType.HIDE)

    // without definitions the result is the input
    if (nodes.length === 0) {
      return input
    }

    const output: Shape = { fields: new Map(), open: false }
    this.result ??= output

    for (const node of nodes) {
      if (node.type === QueryType.ALL) {
        copyAll(output, input)
      } else if (node.type === QueryType.EXCLUDE) {
        if (!hasField(input, node.name) && !hasField(output, node.name)) {
          this.report(input, [...path, node.name])
        }
        output.fields.delete(node.name)
      } else {
        const alias = node["alias"] ?? node["name"]
        const { shape, exists } = this.readValue(node, input, output, path)

        if (exists || !this.omitUnknown) {
          output.fields.set(alias, shape)
        } else {
          output.fields.delete(alias)
        }
      }
    }

    return output
  }

  private readValue(node: QueryNode, input: MaybeShape, output: Shape, path: string[]): Value {
    switch (node.type) {
    case QueryType.SELECT:
      return this.readField(node, [node.name], input, path)
    case QueryType.ACCESS:
      return this.readField(node, node.keys, input, path)
    case QueryType.GLOBAL_ACCESS:
      return this.readField(node, node.keys, this.global, [])
    case QueryType.NEW_OBJECT:
      return { shape: this.readBlock(node.definitions, input, path), exists: true }
    case QueryType.RENAME:
      return this.readValue(node.node, input, output, path)
    case QueryType.FUNCTION: {
      const args = node.args.map(arg => this.readValue(arg, input, output, path))
      // a function can return any field
      return { shape: this.readBlock(node.definitions, undefined, []), exists: args.every(({ exists }) => exists) }
    }
    case QueryType.ON_RESULT: {
      const global = this.global
      this.global = this.result
      const value = this.readValue(node.node, output, output, path)
      this.global = global
      return value
    }
    }
    return { exists: true }
  }

  private readField(node: { definitions: QueryNode[], indexDefinitions: QueryNode[] }, keys: string[], source: MaybeShape, path: string[]): Value {
    for (const key of keys) {
      path = [...path, key]
      if (!hasField(source, key)) {
        this.report(source, path)
        return { exists: false }
      }
      source = source?.fields.get(key)
    }

    this.readBlock(node.indexDefinitions, source, path)
    return { shape: this.readBlock(node.definitions, source, path), exists: true }
  }

  private report(source: MaybeShape, path: string[]) {
    const available = [...source?.fields.keys() ?? []].join(", ") || "(none)"
    this.unknown.add(`${path.join(".")} doesn't exist. Available: ${available}`)
  }
}

const isVisible = (node: QueryNode) => node.type !== QueryType.HIDE

export function readUnknownFields(schema: Nullable<QMapQuery>, query: Nullable<QMapQuery>, nodes: QueryNode[]): string[] {
  let input = schema ? new FieldChecker(undefined).readBlock(schema.nodes, undefined, []) : undefined

  if (query) {
    const checker = new FieldChecker(input, true)
    const output = checker.readBlock(query.nodes, input, [])
    if (!nodes.some(isVisible)) {
      return [...checker.unknown]
    }
    input = output
  }

  const checker = new FieldChecker(input)
  checker.readBlock(nodes, input, [])
  return [...checker.unknown]
}
