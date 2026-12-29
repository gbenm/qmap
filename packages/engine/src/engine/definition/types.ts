import { ExecutionContext } from "../instance/features/types"

export interface DefinitionNode {
  /** writes in the result, an object or the arguments of a function */
  apply(context: ExecutionContext, result: any, target: any): void
}

export interface DefinitionNodeWithChildren extends DefinitionNode {
  definitions: DefinitionNode[]
}

export interface DefinitionNodeWithChild extends DefinitionNode {
  node: DefinitionNode
}

export interface DefintionNodeWithArgs extends DefinitionNode {
  args: DefinitionNode[]
}
