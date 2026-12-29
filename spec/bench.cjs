/**
 * Compares the speed of both engines with the same query and data. Usage, after `yarn build`:
 *   node spec/bench.cjs
 */
const { execFileSync } = require("child_process")
const os = require("os")
const path = require("path")
const { createQmap } = require("../packages/engine/dist/engine")

// the same work as go/bench_test.go
const query = "{ id, name, price: currency(price_cents), provider { name }, tags: upperCase(tags[]) }"
const createData = count => Array.from({ length: count }, (_, id) => ({
  id, name: "Pencil", price_cents: 250, cost_cents: 90, tags: ["a", "b"], provider: { id: 7, name: "ACME", phone: "555-0101" }
}))

const qmap = createQmap({
  functions: { currency: cents => `$${(cents / 100).toFixed(2)}`, upperCase: text => text.toUpperCase() },
  schemas: "{ client { id, name, price_cents, tags, provider { id, name } } }"
})
const compile = () => qmap(query, { schema: "client" })
const compiled = compile()
const [one] = createData(1)
const list = createData(1_000)

const benchmarks = {
  compile,
  includes: () => compiled.includes(["provider", "name"]),
  object: () => compiled.apply(one),
  list: () => compiled.apply(list),
  json: () => JSON.stringify(compiled.apply(list)),
  request: () => {
    const { includes, apply } = compile()
    includes(["provider"])
    return apply(one)
  }
}

/** nanoseconds of each call: the median of 5 measures of 0.5 s, after warming up */
function measure(run) {
  const once = (milliseconds) => {
    const start = process.hrtime.bigint()
    const end = start + BigInt(milliseconds * 1e6)
    let count = 0
    let now = start
    for (let batch = 1; now < end; now = process.hrtime.bigint(), batch = Math.min(batch * 2, 1_000)) {
      for (let i = 0; i < batch; i++) run()
      count += batch
      if (batch > 1 && Number(now - start) / count > 1e4) batch = 1
    }
    return Number(now - start) / count
  }
  once(500)
  return Array.from({ length: 5 }, () => once(500)).sort((a, b) => a - b)[2]
}

const typescript = Object.fromEntries(Object.entries(benchmarks).map(([name, run]) => [name, measure(run)]))

const output = execFileSync("go", ["test", "-run=^$", "-bench=QMap", "-benchtime=0.5s", "-count=5", "."], { cwd: path.join(__dirname, "../go"), encoding: "utf8" })
const go = {}
for (const [, name, time] of output.matchAll(/^BenchmarkQMap\/(\w+?)(?:-\d+)?\s+\d+\s+([\d.]+) ns\/op/gm)) {
  (go[name] ??= []).push(Number(time))
}
for (const name in go) go[name] = go[name].sort((a, b) => a - b)[2]

const format = time => time === undefined ? "-" : time < 1_000 ? `${time.toFixed(0)} ns` : `${(time / 1_000).toFixed(1)} µs`
console.log(`${os.cpus()[0].model} (${os.cpus().length} cores), Node.js ${process.version}, ${execFileSync("go", ["version"], { encoding: "utf8" }).split(" ")[2]}`)
console.table(Object.fromEntries(Object.keys(go).map(name => [name, { Go: format(go[name]), TypeScript: format(typescript[name]) }])))
