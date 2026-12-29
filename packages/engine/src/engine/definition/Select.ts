import { SelectQueryNode } from "@qmap/compiler"
import { isInheritedName, readField } from "@qmap/utils"
import { applyWithNew, write } from "../instance/features/apply/common"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode, DefinitionNodeWithChildren } from "./types"

export default class SelectDefinition implements DefinitionNodeWithChildren {
  private name: string
  private alias: string
  private isInherited: boolean

  constructor (public def: SelectQueryNode, public definitions: DefinitionNode[]) {
    this.name = def.name
    this.alias = def.alias ?? def.name
    this.isInherited = isInheritedName(def.name)
  }

  apply(context: ExecutionContext, result: any, target: any): void {
    const value = readField(target, this.name, this.isInherited)
    write(result, this.alias, applyWithNew(context, this.definitions, value))
  }
}
