import { compile } from "@qmap/compiler"
import { Nullable } from "@qmap/utils/types"
import { QMapContext } from "../creator/types"
import { createDefinitionsTree, isDefinitionsTree } from "../definition"
import RootDefinition from "../definition/Root"
import { CacheMissError } from "./errors"
import { includes, apply } from "./features"
import { QMapExecutors, QMapOptions } from "./types"
import { createUsageReader } from "./usage"
import { readUnknownFields } from "./unknownFields"
import { findQuery, findSchema, findUnknownFunctions } from "./utils"

export { QMap } from "./types"
export * from "./features"

export function qmap(this: QMapContext<any, any>, target: Nullable<string>, options?: QMapOptions): QMapExecutors {
  let root: RootDefinition | undefined

  const mode = options?.mode ?? this.mode

  if (target && this.cache && mode !== "always-compile") {
    root = this.cache.lookup(target) as any

    if (!root && mode === "only-cache") {
      throw new CacheMissError(target)
    }

    if (root && !isDefinitionsTree(root)) {
      root = createDefinitionsTree(<any> root)
    }
  }

  if (!root) {
    root = createDefinitionsTree(compile(target, { limits: this.limits }))
    if (this.cache && target && root.def.errors.length === 0) {
      if (this.cache.hasKey(target)) {
        this.cache.update(target, root)
      } else {
        this.cache.save(target, root)
      }
    }
  }

  const errors = root.def.errors.length > 0 ? root.def.errors : findUnknownNames(this, root)
  const query = findQuery(this, root.def.query)
  const schema = findSchema(this, options?.schema ?? this.defaultSchema)

  const context = {
    root, context: this, query, schema, errors, variables: options?.variables, getUsage: createUsageReader(root, query, schema)
  }

  let unknownFields: string[] | undefined

  return {
    get unknownFields() {
      return unknownFields ??= errors.length > 0 ? [] : readUnknownFields(schema, query, root.def.definitions)
    },
    apply: apply.bind(context) as any,
    includes: includes.bind(context),
    errors: errors.length > 0 ? errors : undefined,
  }
}

function findUnknownNames(context: QMapContext<any, any>, root: RootDefinition): string[] {
  const { def } = root

  return def.query && !findQuery(context, def.query)
    ? [`Query ${def.query} not found`]
    : findUnknownFunctions(context, root)
}
