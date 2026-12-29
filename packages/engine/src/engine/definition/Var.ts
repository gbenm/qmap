import { VarQueryNode } from "@qmap/compiler"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode } from "./types"

export default class VarDefinition implements DefinitionNode {
  constructor(private def: VarQueryNode) {}

  apply(context: ExecutionContext, args: any): void {
    args.push(context.getVar(this.def.name))
  }
}
