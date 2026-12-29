export { createQmap } from "./creator"
/** @deprecated use createQmap */
export { createQmap as qmapCreator } from "./creator"
export * from "@qmap/cache"
export { CacheMissError } from "./instance/errors"
export type { QMap, QMapExecutors, QMapOptions, QMapVars } from "./instance/types"
export type { ApplyOptions } from "./instance/features/types"
export type { OperateMode, QMapDescriptor, QMapFunction, QMapFunctions, QMapLimits } from "./creator/types"
