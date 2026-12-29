import { QMapIndex } from "@qmap/compiler"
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

export function includes(this: ApplyContext, target: string[]): boolean {
  if (this.errors.length > 0 || !this.root.def.descriptor) {
    return false
  }

  return hasPath(this.getUsage().index, target)
}
