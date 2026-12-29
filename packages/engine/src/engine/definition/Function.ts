import { FunctionQueryNode } from "@qmap/compiler"
import { isNullable } from "@qmap/utils"
import { apply, applyWithNew, write } from "../instance/features/apply/common"
import { ExecutionContext } from "../instance/features/types"
import { DefinitionNode, DefinitionNodeWithChildren, DefintionNodeWithArgs } from "./types"

export default class FunctionDefinition implements DefintionNodeWithArgs, DefinitionNodeWithChildren {
  constructor(private def: FunctionQueryNode, public args: DefinitionNode[], public definitions: DefinitionNode[]) {}

  apply(context: ExecutionContext, result: any, target: any): void {
    const { name, alias, arrayPosition } = this.def

    if (context.usedFunctions && !context.usedFunctions.has(this.def)) {
      write(result, alias, null)
      return
    }

    const fn = context.getFn(name)
    const scopedResult = context.functionScopedResult

    if (!Array.isArray(result)) {
      context.functionScopedResult = result
    }

    const args = apply(context, this.args, [], target)
    context.functionScopedResult = scopedResult

    const value = arrayPosition === undefined ? fn(...args) : this.applyToItems(fn, args, arrayPosition)
    write(result, alias, applyWithNew(context, this.definitions, value))
  }

  private applyToItems(fn: (...args: unknown[]) => unknown, args: unknown[], position: number) {
    const items = args[position]

    if (isNullable(items)) {
      return null
    }

    if (!Array.isArray(items)) {
      throw new Error(`The argument ${position + 1} of ${this.def.name} must be an array, because it has "[]"`)
    }

    return items.map((item) => {
      const itemArgs = args.slice()
      itemArgs[position] = item
      return fn(...itemArgs)
    })
  }
}
