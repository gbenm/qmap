import { RootQueryNode } from "@qmap/compiler"
import { DefinitionTreeCreator } from "./creator"
import RootDefinition from "./Root"

export * from "./types"

export function createDefinitionsTree(root: RootQueryNode<any>): RootDefinition {
  return new DefinitionTreeCreator().root(root)
}

export function isDefinitionsTree(root: unknown) {
  return root instanceof RootDefinition
}
