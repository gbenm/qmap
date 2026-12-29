import { NewObjectQueryNode } from "@qmap/compiler"
import { applyWithNew } from "../instance/features/apply/common"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode, DefinitionNodeWithChildren } from "./types"

export default class NewObjectDefinition implements DefinitionNodeWithChildren {
  constructor(private def: NewObjectQueryNode, public definitions: DefinitionNode[]) {}

  apply(context: ExecutionContext, result: any, target: any): void {
    result[this.def.alias] = applyWithNew(context, this.definitions, target)
  }
}
