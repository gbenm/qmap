import { QueryNode } from "@qmap/compiler"
import { DefinitionNode } from "./definition"

export interface QMapQuery {
  definitions: DefinitionNode[]
  /** the same definitions, to know which fields they use */
  nodes: QueryNode[]
  hasFunctions: boolean
}
