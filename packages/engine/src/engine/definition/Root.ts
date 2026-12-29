import { RootQueryNode } from "@qmap/compiler"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode, DefinitionNodeWithChildren } from "./types"

export default class RootDefinition implements DefinitionNodeWithChildren {
  constructor(public def: RootQueryNode<any>, public definitions: DefinitionNode[], public functions: Set<string>) { }

  apply(context: ExecutionContext, result: any, target: any): void {
    this.definitions.forEach((defNode) => defNode.apply(context, result, target))
  }

  toJSON() {
    return this.def
  }
}
