import { compile } from "@qmap/compiler"
import { Nullable } from "@qmap/utils/types"
import { QMapContext } from "../creator/types"
import { createDefinitionsTree, isDefinitionsTree } from "../definition"
import RootDefinition from "../definition/Root"
import { CacheMissError } from "./errors"
import { includes, apply } from "./features"
import { ApplyContext } from "./features/types"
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

  return new Executors(context)
}

/** a getter in an object literal is defined in each call, and that costs more than compiling a short query */
class Executors implements QMapExecutors {
  readonly errors: string[] | undefined
  readonly apply: QMapExecutors["apply"]
  readonly includes: QMapExecutors["includes"]
  private unknown: string[] | undefined

  constructor(private context: ApplyContext) {
    this.errors = context.errors.length > 0 ? context.errors : undefined
    this.apply = apply.bind(context) as any
    this.includes = includes.bind(context)
  }

  get unknownFields() {
    const { schema, query, root } = this.context
    return this.unknown ??= this.errors ? [] : readUnknownFields(schema, query, root.def.definitions)
  }
}

function findUnknownNames(context: QMapContext<any, any>, root: RootDefinition): string[] {
  const { def } = root

  return def.query && !findQuery(context, def.query)
    ? [`Query ${def.query} not found`]
    : findUnknownFunctions(context, root)
}
