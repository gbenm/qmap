import { DefinitionNode } from "@qmap/engine/definition"
import { isNullable } from "@qmap/utils"
import { ExecutionContext } from "../types"

/** the result is an object or the arguments of a function */
export function write(result: any, name: string, value: unknown) {
  if (Array.isArray(result)) {
    result.push(value)
  } else {
    result[name] = value
  }
}

export function applyWithNew(context: ExecutionContext, definitions: DefinitionNode[], target: any) {
  if (definitions.length === 0) {
    return target ?? null
  }

  return Array.isArray(target)
    ? target.map((item) => apply(context, definitions, {}, item))
    : apply(context, definitions, {}, target)
}

export function apply(context: ExecutionContext, definitions: DefinitionNode[], result: any, target: any): any {
  if (definitions.length === 0) {
    return target ?? null
  }

  if (isNullable(target)) {
    return null
  }

  context.remainingOperations -= definitions.length

  if (context.remainingOperations < 0) {
    throw new Error("The query exceeds the maximum number of operations")
  }

  for (let i = 0; i < definitions.length; i++) {
    definitions[i].apply(context, result, target)
  }

  return result
}
