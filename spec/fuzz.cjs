/**
 * Random queries that look for what the cases don't cover. Usage, after `yarn build`:
 *   node spec/fuzz.cjs [seed] [cases]
 *
 * 1. `includes` is safe: if it says that a field isn't needed, removing it doesn't change the result
 * 2. `unknownFields` is true: what the schema returns doesn't have those fields
 * 3. both engines do the same: the Go tests run the same queries with the results of TypeScript
 */
const { spawnSync } = require("child_process")
const fs = require("fs")
const os = require("os")
const path = require("path")
const { run } = require("./run.cjs")
const { createQmap } = require("../packages/engine/dist/engine")

const seed = Number(process.argv[2] ?? 1)
const count = Number(process.argv[3] ?? 10_000)

// mulberry32. A simple LCG loses precision in JavaScript and repeats a few queries
let state = seed
function random(n) {
  state = (state + 0x6D2B79F5) | 0
  let t = Math.imul(state ^ state >>> 15, 1 | state)
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
  return ((t ^ t >>> 14) >>> 0) % n
}
const pick = options => options[random(options.length)]
const times = (max, create) => Array.from({ length: 1 + random(max) }, create)
const maybe = (n, text) => random(n) ? "" : text()

const names = ["a", "b", "c", "d"]
const oddNames = ["\"a b\"", "'x\\'y'", "\"\\u0061\"", "\"é😀\"", "\"\""]
const name = () => pick(names)
const id = () => random(12) ? name() : pick(oddNames)
const keys = () => id() + maybe(3, () => "." + id() + maybe(3, () => "." + id()))
const literal = () => pick(["1", "-2.5", "true", "@{\"s\\n\"}", "@text", "@list", "@missing"])

const block = depth => ` { ${list(depth - 1)} }`
const list = depth => times(4, () => definition(depth)).join(pick([", ", ";", " ,\n"])) + maybe(8, () => ",")
const field = depth => maybe(7, () => "&.") + keys() + (depth > 0 ? maybe(2, () => maybe(6, () => "#") + block(depth)) : "")
const onResult = depth => `%{${statement(depth - 1)}}`

function call(depth) {
  const args = times(3, () => random(3) ? statement(depth - 1) : literal())
  if (!random(4)) {
    args[0] = random(4) ? `list(${args[0]})[]` : args[0] + "[]"
  }
  return `${random(40) ? pick(["list", "isNull"]) : "unknown"}(${args.join(", ")})` + (depth > 0 ? maybe(4, () => block(depth)) : "")
}

const statement = depth => depth <= 0 ? field(0) : pick([field, field, field, field, call, onResult])(depth)

const definition = depth => pick([
  statement, statement, statement, statement,
  () => "!" + id(),
  () => "...",
  () => random(3) ? "..." : "..." + pick(["", "&."]) + name(),
  () => `${id()}: ${statement(depth)}`,
  () => `${id()}: ${statement(depth)}`,
  () => depth > 0 ? `${id()}: ${block(depth)}` : "d",
  () => depth > 0 && !random(3) ? `~${name()}${block(depth)}` : "c"
])(depth)

function mutate(query) {
  // by characters, half an emoji isn't valid in UTF-8
  const chars = [...query]
  chars.splice(random(chars.length), random(2), pick(["", ..."{}[]()@#!%&.,:;~\"'\\a1 é😀\n"]))
  return chars.join("")
}

const value = depth => pick([() => pick([1, "txt", true, null, 2.5, "é"]), () => object(depth - 1), () => object(depth - 1), () => times(3, () => object(depth - 1))])()
const object = depth => Object.fromEntries([...names, "a b", "é😀", ""].filter(() => random(5)).map(key => [key, depth > 0 ? value(depth) : random(9)]))

function createCase(index) {
  const steps = random(4)
  const query = `${steps & 1 ? "q " : ""}{ ${list(2)} }`

  return {
    name: `#${index}`,
    query: random(8) ? query : mutate(query),
    input: random(12) ? object(2) : [object(1), null, object(1)],
    unknownFields: [],
    variables: { text: "var", list: [1, null, "z"] },
    limits: pick([{}, {}, {}, { maxNodes: 12 }, { maxDepth: 3 }, { maxOperations: 25 }, { maxLength: 60 }]),
    ...steps & 1 ? { queries: `{ q { ${list(2)} } }` } : {},
    ...steps & 2 ? { schemas: `{ s { ${list(2)} } }`, schema: "s" } : {}
  }
}

function getPaths(target, parent = []) {
  if (Array.isArray(target)) {
    return target.flatMap(item => getPaths(item, parent))
  }
  return target && typeof target === "object"
    ? Object.keys(target).flatMap(key => [[...parent, key], ...getPaths(target[key], [...parent, key])])
    : []
}

function remove(target, [key, ...rest]) {
  if (Array.isArray(target)) {
    return target.map(item => remove(item, [key, ...rest]))
  }
  if (!target || typeof target !== "object" || !(key in target)) {
    return target
  }
  const { [key]: field, ...others } = target
  return rest.length === 0 ? others : { ...others, [key]: remove(field, rest) }
}

function hasValue(target, [key, ...rest]) {
  if (Array.isArray(target)) {
    return target.some(item => hasValue(item, [key, ...rest]))
  }
  return key === undefined ? target !== null && target !== undefined : Boolean(target) && typeof target === "object" && hasValue(target[key], rest)
}

/** a missing field and null are the same */
const canonical = target => JSON.stringify(target, (_, field) => field && typeof field === "object" && !Array.isArray(field)
  ? Object.fromEntries(Object.entries(field).filter(([, v]) => v !== null && v !== undefined).sort(([a], [b]) => a < b ? -1 : 1))
  : field ?? null)

const cases = []
const stats = { seed, queries: count, results: 0, errors: 0, notNeeded: 0, needed: 0, neededWithoutEffect: 0, unknownFields: 0 }
const failures = []

for (let i = 0; i < count; i++) {
  const test = createCase(i)
  const paths = [...new Map(getPaths(test.input).map(path => [path.join("."), path])).values()].filter(path => path.every(key => names.includes(key)))
  if (paths.length > 0) {
    test.includes = Object.fromEntries(paths.map(path => [path.join("."), null]))
  }

  const { error, output, includes, unknownFields } = run(createQmap, test)

  if (error !== undefined) {
    stats.errors++
    delete test.includes
    delete test.unknownFields
    cases.push({ ...test, error })
    continue
  }

  stats.results++
  if (JSON.stringify(output).length < 20_000) {
    cases.push({ ...test, output, includes, unknownFields })
  }

  // "%{}" reads the result, not what the schema returns
  if (test.schemas && !test.queries && !test.query.includes("%")) {
    const { output: available } = run(createQmap, { ...test, limits: {}, query: "" })

    for (const message of unknownFields) {
      stats.unknownFields++
      if (hasValue(available, message.split(" doesn't exist")[0].split("."))) {
        failures.push({ message, query: test.query, schemas: test.schemas })
      }
    }
  }

  // with "#{}" the client says what it needs, even if the result has more
  if ([test.query, test.queries, test.schemas].some(text => /#\s*{/.test(text))) {
    continue
  }

  const expected = canonical(output)
  for (const path of paths) {
    const result = run(createQmap, { ...test, limits: {}, includes: undefined, input: remove(test.input, path) })
    const isSame = canonical(result.output) === expected

    if (includes[path.join(".")]) {
      stats.needed++
      stats.neededWithoutEffect += Number(isSame)
    } else {
      stats.notNeeded++
      if (!isSame) {
        failures.push({ path: path.join("."), query: test.query, queries: test.queries, schemas: test.schemas, error: result.error })
      }
    }
  }
}

console.log(stats)

if (failures.length > 0) {
  failures.sort((a, b) => JSON.stringify(a).length - JSON.stringify(b).length)
  console.error(`wrong answers of includes or unknownFields (${failures.length}):`, failures.slice(0, 5))
  process.exitCode = 1
}

const file = path.join(os.tmpdir(), `qmap-fuzz-${process.pid}.json`)
fs.writeFileSync(file, JSON.stringify(cases))

const go = spawnSync("go", ["test", "-count=1", "-run", "TestSpec", "."], {
  cwd: path.join(__dirname, "../go"), encoding: "utf8", env: { ...process.env, QMAP_CASES: file }, maxBuffer: 1 << 28
})
fs.unlinkSync(file)

if (go.status !== 0) {
  const output = go.stdout + go.stderr
  const names = [...output.matchAll(/--- FAIL: TestSpec\/(#\d+)/g)].map(([, name]) => name)
  console.error("Go gave another result:", output.slice(0, 4_000))
  console.error(names.slice(0, 5).map(name => JSON.stringify(cases.find(test => test.name === name))).join("\n"))
  process.exitCode = 1
} else {
  console.log(`Go gave the same ${cases.length} results`)
}
