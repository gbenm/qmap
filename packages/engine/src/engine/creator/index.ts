import { compile, QMapIndex, QueryNode } from "@qmap/compiler"
import { qmap as qmapFn, QMap } from "@qmap/engine/instance"
import { createDefinitionsTreeFrom, DefinitionNode } from "../definition"
import SelectDefinition from "../definition/Select"
import { QMapContext, QMapDescriptor, QMapFunctions, QMapLimits, QMapQueries } from "./types"

const defaultLimits: QMapLimits = {
  maxLength: 10_000,
  maxDepth: 20,
  maxNodes: 1_000,
  maxOperations: 5_000_000
}

function fromDefinitionsToJson(definitions: DefinitionNode[], descriptor: QMapIndex) {
  return definitions.reduce<QMapQueries>((definitions, definition) => {
    if(definition instanceof SelectDefinition) {
      definitions[definition.def.name] = {
        definitions: definition.definitions,
        descriptor: descriptor.index[definition.def.name]
      }
      return definitions
    } else {
      throw new Error("invalid definition")
    }
  }, {})
}

function compileOrThrow(name: string, source: string | undefined) {
  const root = compile(source)

  if (root.errors.length > 0) {
    throw new Error(`Invalid ${name}: ${root.errors.join("; ")}`)
  }

  return root
}

export function qmapCreator<Pctx extends QMapContext<any, any> | undefined, Fns extends QMapFunctions>(descriptor?: QMapDescriptor<Pctx, Fns>): QMap<Pctx, Fns> {
  const { definitions: schemaDefinitions, descriptor: schemaDescriptor } = compileOrThrow("schemas", descriptor?.schemas)
  const { definitions: queryDefinitions, descriptor: queryDescriptor } = compileOrThrow("queries", descriptor?.queries)

  const context: QMapContext<Pctx, Fns> = {
    extends: descriptor?.extends as Pctx,
    functions: descriptor?.functions ?? {} as Fns,
    schemas: fromDefinitionsToJson(builtDefinitionsTreeFrom(schemaDefinitions), schemaDescriptor as QMapIndex),
    queries: fromDefinitionsToJson(builtDefinitionsTreeFrom(queryDefinitions), queryDescriptor as QMapIndex),
    defaultSchema: descriptor?.defaultSchema,
    mode: descriptor?.mode ?? descriptor?.extends?.mode ?? "normal",
    cache: descriptor?.cache ?? descriptor?.extends?.cache,
    limits: { ...defaultLimits, ...descriptor?.extends?.limits, ...descriptor?.limits }
  }

  context.cache?.setComputeFn(({ query, options }) => {
    return compile(query, { limits: context.limits, ...options })
  })

  const qmap = qmapFn.bind(context) as QMap<Pctx, Fns>

  Object.keys(context).forEach(key => qmap[key] = context[key])

  return qmap
}

function builtDefinitionsTreeFrom(nodes: QueryNode<any>[]) {
  return nodes.map(createDefinitionsTreeFrom)
}
