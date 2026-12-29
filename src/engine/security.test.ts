import { qmapCreator } from "."

describe("security", () => {
  const target = { id: 1, secret: 2 }

  test.each(["clent", "", "constructor", "toString"])("the schema \"%s\" doesn't exist", (schema) => {
    const qmap = qmapCreator({ schemas: "{ client { id } }" })
    const message = `Schema "${schema}" not found`

    expect(() => qmap("{ id, secret }", { schema })).toThrow(message)
    expect(() => qmap("{ id, secret }").apply(target, { schema })).toThrow(message)
    expect(() => qmap("{ id, secret }").includes(["secret"], { schema })).toThrow(message)
  })

  test("a wrong defaultSchema is also an error", () => {
    expect(() => qmapCreator({ defaultSchema: "clent" })("{ id }")).toThrow("Schema \"clent\" not found")
  })

  test("without schema, or with one of the parent, it works like before", () => {
    const parent = qmapCreator({ schemas: "{ client { id } }" })

    expect(qmapCreator({ extends: parent })("{ id, secret }", { schema: "client" }).apply(target)).toEqual({ id: 1, secret: null })
    expect(parent("{ id, secret }", { schema: null }).apply(target)).toEqual(target)
    expect(parent("{ id, secret }").apply(target)).toEqual(target)
  })

  test.each(["{ __proto__ { ... } }", "{ a { __proto__ { id, ..., !id } } }", "{ __proto__.x, &.__proto__.y }"])("%s doesn't change Object.prototype", (query) => {
    const before = Object.getOwnPropertyNames(Object.prototype)
    qmapCreator()(query)
    const added = Object.getOwnPropertyNames(Object.prototype).filter(name => !before.includes(name))
    added.forEach(name => delete Object.prototype[name])

    expect(added).toEqual([])
  })

  test.each([
    "{ x: constructor }",
    "{ x: constructor.config }",
    "{ x: constructor { config } }",
    "{ x: &.constructor.config }",
    "{ x: id(constructor) }",
    "{ x: __proto__.constructor.config }"
  ])("%s doesn't read the class of the target", (query) => {
    class Model {
      static config = { password: "secret" }
      id = 1
    }

    const { apply } = qmapCreator({ functions: { id: value => value } })(query)
    const { x } = apply(new Model())

    expect(typeof x).not.toBe("function")
    expect(JSON.stringify({ x })).not.toContain("secret")
  })

  test("an own field can have any name, and the getters of the class still work", () => {
    class Model {
      get name() { return "test" }
    }

    expect(qmapCreator()("{ constructor }").apply({ constructor: "own" })).toEqual({ constructor: "own" })
    expect(qmapCreator()("{ name }").apply(new Model())).toEqual({ name: "test" })
  })
})
