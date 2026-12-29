import { compile } from "@qmap/compiler"
import { qmap as qmapFn, QMap } from "@qmap/engine/instance"
import { createDefinitionsTree } from "../definition"
import RootDefinition from "../definition/Root"
import SelectDefinition from "../definition/Select"
import { findUnknownFunctions } from "../instance/utils"
import { QMapContext, QMapDescriptor, QMapFunctions, QMapLimits, QMapQueries } from "./types"

const defaultLimits: QMapLimits = {
  maxLength: 10_000,
  maxDepth: 20,
  maxNodes: 1_000,
  maxOperations: 5_000_000
}

function getQueriesByName(source: string, { definitions, functions }: RootDefinition): QMapQueries {
  const queries: QMapQueries = {}

  definitions.forEach((definition) => {
    if (!(definition instanceof SelectDefinition)) {
      throw new Error(`Invalid ${source}: each definition must be like name { ... }`)
    }

    queries[definition.def.name] = {
      definitions: definition.definitions,
      nodes: definition.def.definitions,
      hasFunctions: functions.size > 0
    }
  })

  return queries
}

export function qmapCreator<Pctx extends QMapContext<any, any> | undefined, Fns extends QMapFunctions>(descriptor?: QMapDescriptor<Pctx, Fns>): QMap<Pctx, Fns> {
  const context: QMapContext<Pctx, Fns> = {
    extends: descriptor?.extends as Pctx,
    functions: descriptor?.functions ?? {} as Fns,
    schemas: {},
    queries: {},
    defaultSchema: descriptor?.defaultSchema,
    mode: descriptor?.mode ?? descriptor?.extends?.mode ?? "normal",
    cache: descriptor?.cache ?? descriptor?.extends?.cache,
    limits: { ...defaultLimits, ...descriptor?.extends?.limits, ...descriptor?.limits }
  }

  const load = (name: "schemas" | "queries") => {
    const root = createDefinitionsTree(compile(descriptor?.[name]))
    const errors = root.def.errors.length > 0 ? root.def.errors : findUnknownFunctions(context, root)

    if (errors.length > 0) {
      throw new Error(`Invalid ${name}: ${errors.join("; ")}`)
    }

    context[name] = getQueriesByName(name, root)
  }

  load("schemas")
  load("queries")

  context.cache?.setComputeFn(({ query, options }) => {
    return compile(query, { limits: context.limits, ...options })
  })

  const qmap = qmapFn.bind(context) as QMap<Pctx, Fns>

  Object.keys(context).forEach(key => qmap[key] = context[key])

  return qmap
}
