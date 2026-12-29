/* eslint-disable */
// Generates the animated demos of the README and the docs, the results come from the engine.
// Usage: yarn build && node docs/tools/demos.cjs
const fs = require("node:fs")
const path = require("node:path")
const { qmapCreator } = require("../../packages/engine/dist/engine")

const SECONDS = 4
const LINE = 21
const WIDTH = 800
const colors = { text: "#e6edf3", muted: "#9198a1", key: "#79c0ff", string: "#a5d6ff", ok: "#3fb950", bad: "#ff7b72", accent: "#d2a8ff" }

const product = { id: 1, name: "Pencil", price_cents: 250, cost_cents: 90, provider: { id: 7, name: "ACME", phone: "555-0101" } }
const functions = { currency: cents => `$${(cents / 100).toFixed(2)}` }
const json = value => JSON.stringify(value, null, 2).split("\n")
const bytes = value => `${Buffer.byteLength(JSON.stringify(value))} B`

const select = qmapCreator({ functions })
const selectStep = (title, query) => {
  const result = select(query.join("\n")).apply(product)
  return { title, left: query, right: json(result), status: [bytes(result), "ok"] }
}

const schemas = qmapCreator({ schemas: "{ admin { ... }, client { name, price_cents } }" })
const pricing = ["{", "  name,", "  price_cents,", "  cost_cents", "}"]
const schemaStep = (schema) => {
  const left = [...pricing, "", `schema: "${schema}"`]
  try {
    return { title: `The role is "${schema}"`, left, right: json(schemas(pricing.join("\n"), { schema }).apply(product)), status: ["200", "ok"] }
  } catch (error) {
    return { title: "An unknown schema is an error, not data", left, right: ["Error:", error.message], status: ["Error", "bad"] }
  }
}

const includesStep = (query) => {
  const included = select(query.join("\n")).includes(["provider"])
  return {
    title: included ? "They ask for the provider: do the join" : "Nobody asks for the provider: no join",
    left: query,
    right: ["includes([\"provider\"])", `// ${included}`, "", "SELECT * FROM products", ...(included ? ["JOIN providers", "  USING (provider_id)"] : [])],
    status: included ? ["with join", "accent"] : ["no join", "ok"]
  }
}

const demos = {
  select: { labels: ["The client asks", "The API responds"], steps: [
    { title: "Without qmap: everything, always", left: ["GET /products/1"], right: json(product), status: [bytes(product), "bad"] },
    selectStep("Only the fields it needs", ["{", "  name,", "  price_cents", "}"]),
    selectStep("Functions of the server and new names", ["{", "  name,", "  price: currency(price_cents)", "}"]),
    selectStep("Nested fields", ["{", "  name,", "  provider { name }", "}"])
  ] },
  schemas: { labels: ["The same query", "The API responds"], steps: ["admin", "client", "clent"].map(schemaStep) },
  includes: { labels: ["The client asks", "The server decides"], steps: [
    includesStep(["{", "  name,", "  price_cents", "}"]),
    includesStep(["{", "  name,", "  provider { name }", "}"])
  ] }
}

const escape = text => text.replace(/&/g, "&amp;").replace(/</g, "&lt;")
const highlight = line => line
  .split(/("[^"]*"(?=:)|"[^"]*"|\/\/.*|\b(?:SELECT|FROM|JOIN|USING|Error)\b|[\w$]+(?=\())/)
  .map((part, i, parts) => {
    if (i % 2 === 0) return escape(part)
    const kind = part.startsWith("//") ? "muted" : part.startsWith("\"") ? (parts[i + 1].startsWith(":") ? "key" : "string") : part === "Error" ? "bad" : "accent"
    return `<tspan class="${kind}">${escape(part)}</tspan>`
  }).join("")

function render({ labels, steps }) {
  const total = SECONDS * steps.length
  const rows = Math.max(...steps.flatMap(({ left, right }) => [left.length, right.length]))
  const height = 108 + rows * LINE + 24
  const share = 100 / steps.length
  const column = (lines, x, delay) => lines.map((line, i) =>
    `<text class="line" style="--d:${(delay + i * 0.12).toFixed(2)}s" x="${x}" y="${112 + i * LINE}">${highlight(line)}</text>`).join("\n")

  const groups = steps.map(({ title, left, right, status }, i) => `<g class="step" style="--s:${i * SECONDS}s">
<text class="title" x="24" y="36">${escape(title)}</text>
${column(left, 40, 0.1)}
${column(right, 424, 0.9)}
<text class="label ${status[1]}" x="760" y="84" text-anchor="end">${escape(status[0])}</text>
</g>`).join("\n")

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" role="img">
<title>${escape(steps.map(({ title }) => title).join(". "))}</title>
<style>
text{font:15px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;fill:${colors.text};white-space:pre}
.title{font:600 17px system-ui,-apple-system,"Segoe UI",sans-serif}
.label{font:13px system-ui,-apple-system,"Segoe UI",sans-serif;fill:${colors.muted}}
${Object.entries(colors).slice(1).map(([name, color]) => `.${name}{fill:${color}}`).join("")}
.step{opacity:0;animation:step ${total}s linear var(--s) infinite}
.line{animation:line ${total}s ease-out calc(var(--s) + var(--d)) infinite backwards}
@keyframes step{0%,${(share - 1).toFixed(2)}%{opacity:1}${share.toFixed(2)}%,100%{opacity:0}}
@keyframes line{0%{opacity:0;transform:translateY(6px)}${(share / 12).toFixed(2)}%,100%{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.step,.line{animation:none}.step:first-of-type{opacity:1}}
</style>
<rect x=".5" y=".5" width="${WIDTH - 1}" height="${height - 1}" rx="10" fill="#0d1117" stroke="#3d444d"/>
<rect x="24" y="60" width="368" height="${height - 84}" rx="6" fill="#151b23"/>
<rect x="408" y="60" width="368" height="${height - 84}" rx="6" fill="#151b23"/>
<text class="label" x="40" y="84">${labels[0]}</text>
<text class="label" x="424" y="84">${labels[1]}</text>
${groups}
</svg>
`
}

const target = path.join(__dirname, "../static/img/demos")
fs.mkdirSync(target, { recursive: true })
for (const [name, demo] of Object.entries(demos)) {
  fs.writeFileSync(path.join(target, `${name}.svg`), render(demo))
}
