import { Nullable } from "@qmap/utils/types"
import { OperateMode, QMapContext, QMapFunctions } from "../creator/types"
import { ApplyOptions } from "./features/types"

export interface QMap<Pctx extends QMapContext<any, any> | undefined = any, Fns extends QMapFunctions = any> extends QMapContext<Pctx, Fns> {
  (query: Nullable<string>, options?: Nullable<QMapOptions>): QMapExecutors
}

export interface QMapExecutors {
  errors: string[] | undefined
  apply<T>(target: any, options?: Nullable<ApplyOptions>): T
  includes: (path: string[]) => boolean
}

export interface QMapVars {
  [key: string]: unknown
}

export interface QMapOptions {
  schema?: Nullable<string>
  variables?: QMapVars
  mode?: OperateMode
}
