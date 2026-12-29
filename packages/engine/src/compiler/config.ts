export interface QueryLimits {
  /** characters of the query */
  maxLength: number
  /** nested levels, after expanding the spreads */
  maxDepth: number
  /** nodes of the query, after expanding the spreads */
  maxNodes: number
}

export interface CompilerConfig {
  mode: "compact" | "extended"
  ignoreIndex: boolean
  limits?: Partial<QueryLimits>
}
