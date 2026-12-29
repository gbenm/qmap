import { Nullable } from "@qmap/utils/types"
import { OperateMode, QMapContext, QMapFunctions } from "../creator/types"
import { ApplyOptions } from "./features/types"

export interface QMap<Pctx extends QMapContext<any, any> | undefined = any, Fns extends QMapFunctions = any> extends QMapContext<Pctx, Fns> {
  (query: Nullable<string>, options?: Nullable<QMapOptions>): QMapExecutors
}

export interface QMapExecutors {
  errors: string[] | undefined
  /**
   * A message for each field of the query that the schema doesn't have, with the available ones. They are
   * null in the result, so an agent could think that there is no data. It doesn't need the data, and it
   * can't check what a schema has with "..."
   */
  readonly unknownFields: string[]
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
