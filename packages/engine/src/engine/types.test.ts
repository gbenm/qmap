import { CacheMissError, createQmap, QMap, QMapFunctions, QMapLimits, QMapOptions } from "."
import InMemoryCache from "../cache/__testing__/InMemoryCache"

test("who uses the package can name its types and errors", () => {
  const functions: QMapFunctions = { upperCase: (text: string) => text.toUpperCase() }
  const limits: Partial<QMapLimits> = { maxNodes: 10 }
  const options: QMapOptions = { mode: "only-cache" }
  const compile = (qmap: QMap) => qmap("{ upperCase(name) }", options)

  expect(() => compile(createQmap({ functions, limits, cache: new InMemoryCache() as any }))).toThrow(CacheMissError)
})
