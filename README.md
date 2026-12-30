# QMap

![NPM](https://img.shields.io/npm/l/@qmap/engine)
![npm](https://img.shields.io/npm/v/@qmap/engine)

**Let the clients of your REST API choose the fields they get, without losing control of what they can see.**

Your endpoint returns this, and most screens need two fields:

```json
{
  "id": 1,
  "name": "Pencil",
  "price_cents": 250,
  "cost_cents": 90,
  "provider": { "id": 7, "name": "ACME", "phone": "555-0101" }
}
```

With qmap the client sends a query with what it needs:

```
{
  name,
  price: currency(price_cents)
}
```

And gets only that:

```json
{ "name": "Pencil", "price": "$2.50" }
```

![The client asks for some fields and the API responds only with them](./docs/static/img/demos/select.svg)

## Skip the work that nobody asked for
`includes` tells you if the response needs a field *before* you query the database. It takes the query, the role and
the renamed fields into account, so there is a join only when somebody needs it.

```go
query, err := engine.Compile(body, qmap.WithSchema(user.Role))
// ...
product, err := findProduct(id, query.Includes("provider"))
// ...
result, err := query.Apply(product)
```

![There is a join only if the query asks for the provider](./docs/static/img/demos/includes.svg)

## Limit what each role can see
The `schemas` live in the server. The same query returns only what the role allows.

![The same query with the roles admin and client](./docs/static/img/demos/schemas.svg)

## Server
There is an engine for Go and another one for TypeScript, without dependencies. Use the one of your server: the language,
the limits and the results are the same, and both run the same tests.

| | Go | TypeScript |
|---|---|---|
| Compile the query | 1.9 µs | 6.6 µs |
| `apply` to a list of 1 000 objects | 0.91 ms | 0.51 ms |
| A complete request with an object | 5.3 µs | 9.2 µs |

[More measurements](https://gbenm.github.io/qmap/docs/intro#performance), and how to repeat them.

### Go
```bash
go get github.com/gbenm/qmap/go
```

It reads structs by their `json` names, maps and slices.

```go
// once, when the server starts
engine, err := qmap.New(qmap.Config{
	Functions: map[string]qmap.Function{"currency": currency},
	Schemas: `{
		admin { ... },
		client { id, name, price_cents, provider { name } }
	}`,
})

// for each request
query, err := engine.Compile(body, qmap.WithSchema(user.Role))

var queryError *qmap.QueryError
if errors.As(err, &queryError) {
	// a response 400 with queryError.Errors
}
```

See the [complete server](https://gbenm.github.io/qmap/docs/server).

### TypeScript and JavaScript
```bash
npm install @qmap/engine
```

It works with any framework.

```javascript
import express from "express"
import { createQmap } from "@qmap/engine"

// once, when the server starts
const qmap = createQmap({
  functions: {
    currency: (cents) => `$${(cents / 100).toFixed(2)}`
  },
  schemas: `{
    admin { ... },
    client { id, name, price_cents, provider { name } }
  }`
})

async function getProduct(req, res) {
  const { errors, includes, apply } = qmap(req.body ?? req.query.query, {
    schema: req.user.role
  })

  if (errors) {
    return res.status(400).json({ errors })
  }

  const product = await findProduct(req.params.id, {
    withProvider: includes(["provider"])
  })

  res.json(apply(product))
}

// Express 5
app.query("/products/:id", express.text(), getProduct)
app.get("/products/:id", getProduct)
```

Without a query, the response has everything that the schema allows.

## Client
Any HTTP client works, the query is only text:

```javascript
const response = await fetch("/products/1", {
  method: "QUERY",
  headers: { "Content-Type": "text/plain" },
  body: "{ name, price: currency(price_cents) }"
})
```

With TypeScript, [`@qmap/client`](https://gbenm.github.io/qmap/docs/client) reads the text of the query to know the type
of the response. There is no code generation, and it weighs less than 1 kB:

```typescript
import { createClient } from "@qmap/client"

const api = createClient<{ "/products/:id": Product }, { currency: string }>({ baseUrl })

const product = await api("/products/:id", "{ name, price: currency(price_cents) }", { params: { id: 1 } })
//    ^ { name: string, price: string }

api("/products/:id", "{ nam }", { params: { id: 1 } })
//                   ^ The field "nam" doesn't exist
```

## Return fewer tokens from an MCP server
An AI agent can also choose the fields. Add an optional argument to a tool of your MCP server, and the response uses less
context. If a name is wrong, the agent knows which fields are available before you read the data.

In [Kakeibo](https://gbenm.github.io/qmap/docs/mcp#a-real-case-kakeibo), a list of 2 000 transactions went from 824 kB to
124 kB with `{ items { date, amount, merchant } }`. Read [how to add it](https://gbenm.github.io/qmap/docs/mcp).

## Why `QUERY` instead of `GET` or `POST`
The HTTP method [`QUERY`](https://www.rfc-editor.org/rfc/rfc10008) (RFC 10008) fits qmap: it's safe, idempotent and
cacheable like `GET`, but the query goes in the body like in `POST`.

If your proxy, CDN or client doesn't support it yet, use `GET` and always encode the query, because `&`, `#`, `%` and `+`
mean something else in a URL:

```javascript
fetch(`/products/1?query=${encodeURIComponent(query)}`)
```

## Queries come from outside
- An invalid query is an error with the line and the column, and it's never applied partially.
- There are [limits](https://gbenm.github.io/qmap/docs/create-instance#limits) of length, depth, nodes and operations,
  enabled by default.
- The [unknown fields](https://gbenm.github.io/qmap/docs/instance#unknown-fields) tell a person or an AI agent that a name
  is wrong, and which ones are available.
- Always use a `schema` if the object has data that the client must not see.

## When to use something else
- To transform JSON inside your own code, use [JSONata](https://jsonata.org) or plain JavaScript.
- For a typed graph across many services, use GraphQL.

## More
- [Documentation](https://gbenm.github.io/qmap/): all the syntax, predefined queries and cache
- [llms.txt](https://gbenm.github.io/qmap/llms.txt): the language in one page, for AI agents
- [Migrate to version 2](https://gbenm.github.io/qmap/docs/migration-v2) ·
  [Documentation of version 1](https://gbenm.github.io/qmap/docs/1.x/intro)
- [Changelog](./packages/engine/CHANGELOG.md)

This repository has both engines and the client. They share the cases in [`spec`](./spec), so they always do the same.
Read [AGENTS.md](./AGENTS.md) before you change something.

## Support the project
If qmap saves you time, you can [buy me a coffee ☕️](https://buymeacoffee.com/gbenm).
