import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode } from "./types"

export default class AllDefinition implements DefinitionNode {
  apply(_: ExecutionContext, result: any, target: any): void {
    if (typeof target === "object" && !Array.isArray(target)) {
      Object.assign(result, target)
    }
  }
}
