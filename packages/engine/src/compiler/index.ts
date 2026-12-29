import { QMapIndex, QueryType, RootQueryNode } from "./query.types"
import { CompilerConfig } from "./config"
import { mergeObjects } from "@qmap/utils"
import { getUsage } from "./indexGenerator"
import { checkLimits } from "./limits"
import { Parser } from "./parser"

export * from "./ASTNode"
export * from "./SymbolTable"
export * from "./astn"
export * from "./query.types"
export * from "./config"
export { getUsage, Usage } from "./indexGenerator"

const defaultConfig: CompilerConfig = {
  mode: "compact",
  ignoreIndex: false
}

export function compile<Index=QMapIndex> (query: string | undefined | null, config: Partial<CompilerConfig> = defaultConfig): RootQueryNode<Index> {
  config = mergeObjects(config, defaultConfig)
  const source = query ?? ""
  const limits = config.limits ?? {}

  try {
    if (source.length > (limits.maxLength ?? Infinity)) {
      throw new Error(`the query exceeds the maximum length (${limits.maxLength})`)
    }

    const root = new Parser(source, limits.maxDepth)
      .parse()
      .generate(config as CompilerConfig) as RootQueryNode<QMapIndex | null>

    checkLimits(root, limits)

    if (!config.ignoreIndex) {
      root.descriptor = getUsage(root.definitions, undefined, true).index
    }

    return root as any
  } catch (error: unknown) {
    return {
      type: QueryType.ROOT,
      definitions: [],
      descriptor: {
        index: {}
      } as any,
      errors: [error instanceof Error ? error.message : String(error)]
    }
  }
}
