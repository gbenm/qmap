import { isNullable } from "@qmap/utils"
import { Nullable } from "@qmap/utils/types"
import { QMapContext, QMapFunction } from "../creator/types"
import RootDefinition from "../definition/Root"
import { QMapQuery } from "../types"

export function findInContext<T>(context: Nullable<QMapContext<any, any>>, type: string, target: Nullable<string>): Nullable<T> {
  if (!context || !target) {
    return null
  }

  const own = Object.prototype.hasOwnProperty.call(context[type], target) ? context[type][target] : null

  return own ?? findInContext<T>(context.extends, type, target)
}

export function findQuery(context: Nullable<QMapContext<any, any>>, query: Nullable<string>): Nullable<QMapQuery> {
  return findInContext<QMapQuery>(context, "queries", query)
}

export function findSchema(context: Nullable<QMapContext<any, any>>, schema: Nullable<string>): Nullable<QMapQuery> {
  if (isNullable(schema)) {
    return null
  }

  const found = findInContext<QMapQuery>(context, "schemas", schema)

  // without this, a wrong name would return the data unfiltered
  if (!found) {
    throw new Error(`Schema "${schema}" not found`)
  }

  return found
}

function functionNames(context: Nullable<QMapContext<any, any>>): string[] {
  return context ? [...new Set([...Object.keys(context.functions), ...functionNames(context.extends)])] : []
}

export function findFunction(context: Nullable<QMapContext<any, any>>, functionName: Nullable<string>): Nullable<QMapFunction> {
  return findInContext(context, "functions", functionName)
}

export function findUnknownFunctions(context: QMapContext<any, any>, { functions }: RootDefinition): string[] {
  return [...functions]
    .filter(name => !findFunction(context, name))
    .map(name => `Function ${name} not found, use one of: ${functionNames(context).sort().join(", ") || "(none)"}`)
}
