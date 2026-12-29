import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode, DefinitionNodeWithChild } from "./types"

export default class OnResultDefinition implements DefinitionNodeWithChild {
  constructor(public node: DefinitionNode) {}

  apply(context: ExecutionContext, result: any): void {
    const globalTarget = context.globalTarget
    const target = Array.isArray(result) ? context.functionScopedResult : result

    context.globalTarget = context.currentResult
    this.node.apply(context, result, target)
    context.globalTarget = globalTarget
  }
}
