import { FunctionQueryNode, getUsage, QMapIndex } from "@qmap/compiler"
import { Nullable } from "@qmap/utils/types"
import RootDefinition from "../definition/Root"
import { QMapQuery } from "../types"

export interface ChainUsage {
  /** fields of the input that are needed */
  index: QMapIndex
  /** functions of the schema and the predefined query whose result is used */
  functions: Set<FunctionQueryNode>
}

/**
 * The data goes through the schema, the predefined query and the query of the client, so their needs
 * are calculated in the opposite order: each one only needs what the next one reads.
 */
export function createUsageReader({ def }: RootDefinition, query: Nullable<QMapQuery>, schema: Nullable<QMapQuery>) {
  let usage: ChainUsage | undefined

  return (): ChainUsage => {
    if (!usage) {
      usage = { index: def.descriptor ?? getUsage(def.definitions, undefined, true).index, functions: new Set() }

      for (const step of [query, schema]) {
        if (step) {
          const { index, functions } = getUsage(step.nodes, usage.index)
          functions.forEach(node => usage?.functions.add(node))
          usage.index = index
        }
      }
    }

    return usage
  }
}
