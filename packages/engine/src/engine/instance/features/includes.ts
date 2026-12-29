import { QMapIndex } from "@qmap/compiler"
import { Nullable } from "@qmap/utils/types"
import { QMapIncludesOptions } from "../types"
import { findSchema } from "../utils"
import { ApplyContext } from "./types"

function hasPath(index: QMapIndex | undefined, path: string[]): boolean {
  for (const key of path) {
    if (index?.all && !index.exclude?.[key]) {
      return true
    }

    index = index?.index[key]
    if (!index) {
      return false
    }
  }

  return true
}

export function includes(this: ApplyContext, target: string[], overrideOptions?: Nullable<QMapIncludesOptions>): boolean {
  if (this.errors.length > 0 || !this.root.def.descriptor) {
    return false
  }

  const schema = overrideOptions?.schema
    ? findSchema(this.context, overrideOptions.schema)
    : this.schema

  return hasPath(this.getUsage(schema).index, target)
}
