import { PrimitiveNode } from "@qmap/compiler"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode } from "./types"

export default class PrimitiveDefinition implements DefinitionNode {
  constructor(private def: PrimitiveNode) {}

  apply(_: ExecutionContext, args: any): void {
    args.push(this.def.val)
  }
}
