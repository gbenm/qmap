import { qmapCreator } from "."
import HashCache from "../cache/__testing__/HashCache"
import InMemoryCache from "../cache/__testing__/InMemoryCache"

test("primitive literals", () => {
  const qmap = qmapCreator({ functions: { list: (...args: unknown[]) => args } })
  const { errors, apply } = qmap(String.raw`{ r: list(@{"a\n\"\u0041\x42\\"}, @{'it\'s'}, @{-1.5}, @{+010}, @{true}, @{false}) }`)

  expect(errors).toBeUndefined()
  expect(apply({})).toEqual({ r: ["a\n\"AB\\", "it's", -1.5, 10, true, false] })
})

test("exclude a quoted id", () => {
  const qmap = qmapCreator({ schemas: "{ user { ..., !\"pass word\" } }" })
  expect(qmap(null, { schema: "user" }).apply({ id: 1, "pass word": "x" })).toEqual({ id: 1 })
})

test("inherited properties are not functions, queries or schemas", () => {
  const qmap = qmapCreator({})
  expect(qmap("{ constructor(id) }").errors).toEqual(["Function constructor not found, use one of: (none)"])
  expect(qmap("constructor { id }").errors).toEqual(["Query constructor not found"])
})

test("options of one call don't leak into the next ones", () => {
  const cache = new InMemoryCache().accept(new HashCache())
  const qmap = qmapCreator({ cache: cache as any, schemas: "{ user { id }, admin { ... } }" })

  expect(() => qmap("{ id }", { mode: "only-cache" })).toThrow()
  expect(() => qmap("{ id }")).not.toThrow()

  const executors = qmap(null, { schema: "user" })
  const target = { id: 1, secret: 2 }
  expect(executors.apply(target, { schema: "admin" })).toEqual(target)
  expect(executors.apply(target)).toEqual({ id: 1 })
  expect(executors.includes(["secret"], { schema: "admin" })).toBe(true)
  expect(executors.includes(["secret"])).toBe(false)
})

describe("unknown schema", () => {
  const qmap = qmapCreator({ schemas: "{ user { id } }" })
  const target = { id: 1, secret: 2 }
  const error = "Schema \"usr\" not found"

  test("throws instead of returning unfiltered data", () => {
    expect(() => qmap(null, { schema: "usr" })).toThrow(error)
    expect(() => qmap(null, { schema: "" })).toThrow("Schema \"\" not found")
    expect(() => qmap(null).apply(target, { schema: "usr" })).toThrow(error)
    expect(() => qmap(null).includes(["id"], { schema: "usr" })).toThrow(error)
    expect(() => qmapCreator({ defaultSchema: "usr" })(null)).toThrow(error)
  })

  test("no schema and inherited schemas keep working", () => {
    expect(qmap(null).apply(target)).toEqual(target)
    expect(qmap(null, { schema: null }).apply(target)).toEqual(target)
    expect(qmapCreator({ extends: qmap })(null, { schema: "user" }).apply(target)).toEqual({ id: 1 })
  })
})

test("qmapCreator rejects invalid schemas and queries", () => {
  expect(() => qmapCreator({ schemas: "{ user { id, } , , }" })).toThrow("Invalid schemas: ")
  expect(() => qmapCreator({ schemas: "{ user { ...missing } }" })).toThrow("Cannot find missing in scope")
  expect(() => qmapCreator({ queries: "{ user { id }" })).toThrow("Invalid queries: ")
  expect(() => qmapCreator({ schemas: "", queries: "{}" })).not.toThrow()
})

describe("invalid client queries", () => {
  const qmap = qmapCreator()

  test.each([
    ["{ id", "line 1, col 4: unexpected end of query, expected \",\" or \"}\""],
    ["{\n  id name\n}", "line 2, col 5: unexpected \"name\", expected \",\" or \"}\""],
    ["{ id } { secret }", "line 1, col 7: unexpected \"{\", expected end of query"],
    ["{ a + b }", "line 1, col 4: unexpected \"+\""],
    ["{ a {} }", "line 1, col 5: unexpected \"}\", expected a name"],
    ["{ fn(a[], b[]) }", "line 1, col 11: unexpected \"[\", expected only one array argument. \"[]\" goes at the end of a function argument, e.g. upperCase(products.name[])"],
    ["{ fn(a[].b) }", "line 1, col 8: unexpected \".\", expected \")\". \"[]\" goes at the end of a function argument, e.g. upperCase(products.name[])"],
    ["{ [fn(a)] }", "line 1, col 2: unexpected \"[\", expected a name. \"[]\" goes at the end of a function argument, e.g. upperCase(products.name[])"],
    ["{ fn(@[a]) }", "line 1, col 6: unexpected \"[\", expected an unquoted name. \"[]\" goes at the end of a function argument, e.g. upperCase(products.name[])"],
    ["{ fn!(a) }", "line 1, col 4: unexpected \"!\", expected \",\" or \"}\". The functions are called without \"!\""],
    ["{ ...missing }", "Cannot find missing in scope"]
  ])("%j", (query, message) => {
    const { errors, apply, includes } = qmap(query)
    expect(errors).toEqual([message])
    expect(() => apply({ id: 1 })).toThrow(`Invalid query: ${message}`)
    expect(includes(["id"])).toBe(false)
  })

  test("are not cached", () => {
    const cache = new InMemoryCache()
    qmapCreator({ cache })("{ id")
    expect(cache.hasKey("{ id")).toBe(false)
  })
})

describe("limits", () => {
  const spreadBomb = `{ ~n0 { x }, ${
    Array.from({ length: 18 }, (_, i) => `~n${i + 1} { a: z { ...n${i} }, b: z { ...n${i} } }`).join()
  }, r { ...n18 } }`

  test.each([
    ["length", `{ ${"a".repeat(10_000)} }`],
    ["depth", "{ a ".repeat(21) + "}".repeat(21)],
    ["number of nodes", `{ ${"a, ".repeat(1001)} }`],
    ["number of nodes", spreadBomb]
  ])("maximum %s", (limit, query) => {
    expect(qmapCreator()(query).errors?.[0]).toContain(`exceeds the maximum ${limit}`)
    expect(qmapCreator({ limits: { maxLength: Infinity, maxDepth: 40, maxNodes: Infinity } })("{ a { b } }").errors).toBeUndefined()
  })

  test("the depth counts the expanded spreads", () => {
    const query = "{ ~a { x { y } }, b { ...a } }"
    expect(qmapCreator({ limits: { maxDepth: 3 } })(query).errors).toBeUndefined()
    expect(qmapCreator({ limits: { maxDepth: 2 } })(query).errors).toHaveLength(1)
  })

  test("maximum number of operations", () => {
    const items = Array.from({ length: 50 }, (_, id) => ({ id }))
    const query = "{ items { &.items { &.items { id } } } }"
    expect(() => qmapCreator({ limits: { maxOperations: 10_000 } })(query).apply({ items })).toThrow("maximum number of operations")
    expect(() => qmapCreator()(query).apply({ items })).not.toThrow()
  })

  test("are inherited and don't apply to the schemas of the server", () => {
    const parent = qmapCreator({ limits: { maxNodes: 1 } })
    const qmap = qmapCreator({ extends: parent, schemas: "{ user { id, name } }" })
    expect(qmap("{ id, name }").errors).toHaveLength(1)
    expect(qmap("{ id }", { schema: "user" }).errors).toBeUndefined()
  })
})

describe("names of Object.prototype", () => {
  test("a query can't write in Object.prototype", () => {
    const qmap = qmapCreator({ schemas: "{ user { id } }" })
    const queries = ["{ __proto__ }", "{ __proto__ { ..., !a } }", "{ a.__proto__ }", "{ constructor.prototype }", "{ ..., !__proto__ }"]
    queries.forEach(query => qmap(query))

    expect(Object.keys(Object.prototype)).toEqual([])
    expect(({} as any).all).toBeUndefined()
    expect(({} as any).exclude).toBeUndefined()
    expect(qmap(null, { schema: "user" }).includes(["secret"])).toBe(false)
  })

  test("the class of the target is not reachable", () => {
    class Model {
      static password = "secret"
      id = 1
    }

    const { apply } = qmapCreator()("{ a: constructor, b: constructor.password, c: __proto__.constructor.password, id }")
    expect(apply(new Model())).toEqual({ a: null, b: null, c: null, id: 1 })
    expect(qmapCreator()("{ constructor }").apply({ constructor: "ACME" })).toEqual({ constructor: "ACME" })
  })

  test("they are not names of spreads", () => {
    expect(qmapCreator()("{ ...constructor }").errors).toEqual(["Cannot find constructor in scope"])
  })
})

test("spread in the return of a function", () => {
  const qmap = qmapCreator({ functions: { first: (items) => items[0] } })
  const { apply } = qmap("{ ~common { id }, item: first(items) { ...common } }")
  expect(apply({ items: [{ id: 1, secret: 2 }] })).toEqual({ item: { id: 1 } })
})

describe("functions", () => {
  const qmap = qmapCreator({
    extends: qmapCreator({ functions: { upperCase: (text: string) => text.toUpperCase() } }),
    functions: { list: (...args: unknown[]) => args }
  })

  test("the error has the available names", () => {
    expect(qmap("{ uper(name), list(uper(name)) }").errors).toEqual(["Function uper not found, use one of: list, upperCase"])
  })

  test("literals and items", () => {
    const { apply } = qmap("{ r: list(true, -1.5, items[], \"true\"), u: upperCase(items[]), n: upperCase(none[]) }")
    expect(apply({ items: ["a", "b"], true: "field" })).toEqual({
      r: [[true, -1.5, "a", "field"], [true, -1.5, "b", "field"]],
      u: ["A", "B"],
      n: null
    })
    expect(() => qmap("{ upperCase(name[]) }").apply({ name: "a" })).toThrow("The argument 1 of upperCase must be an array")
  })

  test("%{} reads the result of its own level after other functions", () => {
    const { apply } = qmap("{ x: id, r: list(a { list(id) }, %{x}) }")
    expect(apply({ id: 1, a: { id: 2 } })).toEqual({ x: 1, r: [{ id: [2] }, 1] })
  })
})

test("only the objects have fields", () => {
  const { apply } = qmapCreator()("{ name { length }, tags { ... }, toString }")
  expect(apply({ name: "abc", tags: ["ab"] })).toEqual({ name: { length: null }, tags: [{}], toString: null })
})
