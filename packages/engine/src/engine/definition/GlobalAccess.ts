import { ExecutionContext } from "../instance/features/types"
import AccessDefinition from "./Access"

export default class GlobalAccessDefinition extends AccessDefinition {
  apply(context: ExecutionContext, result: any) {
    super.apply(context, result, context.globalTarget)
  }
}
