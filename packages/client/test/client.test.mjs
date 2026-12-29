import assert from "node:assert/strict"
import { createServer } from "node:http"
import { after, before, test } from "node:test"
import { createClient, RequestError } from "../dist/index.js"

let server, baseUrl
const requests = []

before(async () => {
  server = createServer(async (req, res) => {
    let body = ""
    for await (const chunk of req) body += chunk
    requests.push({ method: req.method, url: req.url, type: req.headers["content-type"], auth: req.headers.authorization, body })
    const status = req.url.startsWith("/bad") ? 400 : req.url.startsWith("/html") ? 502 : 200
    res.statusCode = status
    res.end(status === 502 ? "<h1>Bad gateway</h1>" : JSON.stringify(status === 400 ? { errors: ["line 1, col 2: x"] } : { ok: true }))
  })
  await new Promise(resolve => server.listen(0, resolve))
  baseUrl = `http://localhost:${server.address().port}`
})

after(() => server.close())

const last = () => requests[requests.length - 1]

test("QUERY sends the query in the body", async () => {
  const api = createClient({ baseUrl, headers: { authorization: "token" } })
  assert.deepEqual(await api("/products/:id/:name", "{ name }", { params: { id: 1, name: "a/b" } }), { ok: true })
  assert.deepEqual(last(), { method: "QUERY", url: "/products/1/a%2Fb", type: "text/plain", auth: "token", body: "{ name }" })
})

test("GET encodes the query", async () => {
  const query = "{ a: b & c #{ d }, x: \"100% +\" }"
  await createClient({ baseUrl, method: "GET" })("/products?page=2", query)
  assert.equal(last().method, "GET")
  const url = new URL(last().url, baseUrl)
  assert.equal(url.searchParams.get("query"), query)
  assert.equal(url.searchParams.get("page"), "2")
})

test("the port of the URL isn't a param", async () => {
  await createClient({ baseUrl: "" })(baseUrl + "/x", "{}")
  assert.equal(last().url, "/x")
})

test("a missing param is an error before the request", async () => {
  const count = requests.length
  await assert.rejects(createClient({ baseUrl })("/products/:id", "{}"), /Missing param "id"/)
  assert.equal(requests.length, count)
})

test("the errors have what the server said", async () => {
  await assert.rejects(createClient({ baseUrl })("/bad", "{"), (error) => {
    assert.ok(error instanceof RequestError)
    assert.equal(error.status, 400)
    assert.deepEqual(error.errors, ["line 1, col 2: x"])
    assert.match(error.message, /400.*line 1, col 2: x/)
    return true
  })
  await assert.rejects(createClient({ baseUrl })("/html", "{}"), error => error.status === 502 && error.errors.length === 0)
})
