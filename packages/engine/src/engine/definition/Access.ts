import { AccessQueryNode, GlobalAccessQueryNode } from "@qmap/compiler"
import { isNullable, readField } from "@qmap/utils"
import { apply, write } from "../instance/features/apply/common"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode, DefinitionNodeWithChildren } from "./types"

export default class AccessDefinition implements DefinitionNodeWithChildren {
  constructor(public def: AccessQueryNode | GlobalAccessQueryNode, public definitions: DefinitionNode[]) {}

  apply(context: ExecutionContext, result: any, target: any) {
    write(result, this.def.alias, this.read(context, target, 0))
  }

  protected read(context: ExecutionContext, target: any, index: number): any {
    const { keys } = this.def

    for (; index < keys.length; index++) {
      if (isNullable(target)) {
        return null
      }

      target = readField(target, keys[index])

      if (Array.isArray(target)) {
        return target.map((item) => this.read(context, item, index + 1))
      }
    }

    return apply(context, this.definitions, {}, target)
  }
}
