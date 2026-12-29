import { compile } from "@qmap/compiler"
import { Nullable } from "@qmap/utils/types"
import { QMapContext } from "../creator/types"
import { createDefinitionsTree, isDefinitionsTree } from "../definition"
import RootDefinition from "../definition/Root"
import { CacheMissError } from "./errors"
import { includes, apply } from "./features"
import { QMapExecutors, QMapOptions } from "./types"
import { findFunction, findQuery, findSchema, functionNames } from "./utils"

export { QMap } from "./types"
export * from "./features"

export function qmap(this: QMapContext<any, any>, target: Nullable<string>, options?: QMapOptions): QMapExecutors {
  let root: RootDefinition | undefined

  const mode = options?.mode ?? this.mode

  if (target && this.cache && mode !== "compiler") {
    root = this.cache.lookup(target) as any

    if (!root && mode === "only-cache") {
      throw new CacheMissError(target)
    }

    if (root && !isDefinitionsTree(root)) {
      root = createDefinitionsTree(<any> root)
    }
  }

  if (!root) {
    root = createDefinitionsTree(compile(target, { ignoreIndex: options?.ignoreIndex ?? false, limits: this.limits }))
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

  return {
    apply: apply.bind({ root, context: this, query, schema, errors, variables: options?.variables }) as any,
    includes: includes.bind({ root: root.def, context: this, query, schema, errors }),
    errors: errors.length > 0 ? errors : undefined,
  }
}

function findUnknownNames(context: QMapContext<any, any>, { def, functions }: RootDefinition): string[] {
  const errors = [...functions]
    .filter(name => !findFunction(context, name))
    .map(name => `Function ${name} not found, use one of: ${functionNames(context).sort().join(", ") || "(none)"}`)

  if (def.query && !findQuery(context, def.query)) {
    errors.push(`Query ${def.query} not found`)
  }

  return errors
}
