import { FunctionQueryNode } from "@qmap/compiler"
import RootDefinition from "@qmap/engine/definition/Root"
import { QMapQuery } from "@qmap/engine/types"
import { Nullable } from "@qmap/utils/types"
import { QMapContext, QMapFunction } from "../../creator/types"
import { ChainUsage } from "../usage"
import { QMapVars } from "../types"
import { QMapOptions } from "../types"

export interface ApplyContext {
  root: RootDefinition
  context: QMapContext<any, any>
  query: Nullable<QMapQuery>
  schema: Nullable<QMapQuery>
  variables: Nullable<QMapVars>
  errors: string[]
  getUsage: (schema: Nullable<QMapQuery>) => ChainUsage
}

export interface ExecutionContext {
  getVar: (name: string) => unknown
  getFn: (name: string) => QMapFunction
  globalTarget: any
  currentResult: any
  functionScopedResult?: any
  remainingOperations: number
  /** the others return null, all are executed if it's undefined */
  usedFunctions?: Set<FunctionQueryNode>
}

export interface ApplyOptions extends QMapOptions {
  over?: string[]
}
