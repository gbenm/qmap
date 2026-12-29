import { QueryLimits } from "./config"
import { QueryNode, QueryType, RootQueryNode } from "./query.types"

export function checkNodes(count: number, maxNodes = Infinity) {
  if (count > maxNodes) {
    throw new Error(`the query exceeds the maximum number of nodes (${maxNodes})`)
  }
}

/** a short query can expand to millions of nodes by nesting spreads */
export function checkLimits(root: RootQueryNode<any>, { maxDepth = Infinity, maxNodes = Infinity }: Partial<QueryLimits>) {
  let count = 0

  const visit = (nodes: QueryNode[] | undefined, depth: number) => nodes?.forEach((node) => {
    // hidden nodes only cost when something spreads them
    if (node.type === QueryType.HIDE) {
      return
    }

    checkNodes(++count, maxNodes)

    if (depth > maxDepth) {
      throw new Error(`the query exceeds the maximum depth (${maxDepth})`)
    }

    visit(node["definitions"], depth + 1)
    visit(node["indexDefinitions"], depth + 1)
    visit(node["args"], depth + 1)
    visit(node["node"] && [node["node"]], depth + 1)
  })

  visit(root.definitions, 1)
}
