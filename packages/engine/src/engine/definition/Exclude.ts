import { ExcludeQueryNode } from "@qmap/compiler"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode } from "./types"

export default class ExcludeDefinition implements DefinitionNode {
  constructor(private def: ExcludeQueryNode) {}

  apply(_: ExecutionContext, result: any): void {
    delete result[this.def.name]
  }
}
