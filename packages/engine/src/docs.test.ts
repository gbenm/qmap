import { compile } from "@qmap/compiler"
import { createQmap } from "@qmap/engine"
import { readdirSync, readFileSync, statSync } from "fs"
import { join } from "path"

const root = join(__dirname, "../../..")

const listFiles = (path: string): string[] => statSync(path).isDirectory()
  ? readdirSync(path).flatMap(name => listFiles(join(path, name)))
  : [path]

const files = [
  ...["README.md", "packages/engine/README.md", "packages/client/README.md", "docs/static/llms.txt"].map(name => join(root, name)),
  ...listFiles(join(root, "docs/docs")).filter(name => /\.mdx?$/.test(name))
]

/** The blocks of qmap, and the queries inside of the code of TypeScript and Go. It doesn't include the inline code */
const findQueries = (text: string) => [...text.matchAll(/(?:```qmap\n([^]*?)\n```|(?:query = |qmap\(|Compile\(|schemas: |queries: |Schemas: +|Queries: +)(?:`([^`]*)`|"(.*?)"(?=[,)\n ])))/g)]
  .map(([, block, multiline, line]) => block ?? multiline ?? line)
  // the documentation of `errors` shows this mistake
  .filter(query => query !== "{ id, name")

const documented = files.flatMap(file => findQueries(readFileSync(file, "utf8")).map(query => [file.slice(root.length + 1), query]))

test("there are documented queries", () => {
  expect(documented.length).toBeGreaterThan(40)
})

test.each(documented)("%s: %s", (_, query) => {
  expect(compile(query).errors).toEqual([])
})

test("the examples of llms.txt have the right result", () => {
  const text = readFileSync(join(root, "docs/static/llms.txt"), "utf8")
  const input = JSON.parse(/^Input: (.*)$/m.exec(text)?.[1] as string)
  const examples = [...text.matchAll(/^\| [^|]+ \| `(.+)` \| (\{.+\}) \|$/gm)]

  const qmap = createQmap({
    functions: {
      currency: (cents: number) => `$${(cents / 100).toFixed(2)}`,
      upperCase: (value: string) => value.toUpperCase(),
      take: (list: unknown[], count: number) => list.slice(0, count)
    }
  })

  expect(examples.length).toBe(12)
  for (const [, query, result] of examples) {
    expect({ query, result: qmap(query).apply(input) }).toEqual({ query, result: JSON.parse(result) })
  }
})
