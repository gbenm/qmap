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

```javascript
const { includes, apply } = qmap(query, { schema: user.role })

const product = await findProduct(id, {
  withProvider: includes(["provider"])
})
```

![There is a join only if the query asks for the provider](./docs/static/img/demos/includes.svg)

## Limit what each role can see
The `schemas` live in the server. The same query returns only what the role allows.

![The same query with the roles admin and client](./docs/static/img/demos/schemas.svg)

## Server
### Node.js
```bash
npm install @qmap/engine
```

No dependencies, and it works with any framework.

```javascript
import express from "express"
import { qmapCreator } from "@qmap/engine"

// once, when the server starts
const qmap = qmapCreator({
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

### Go
```bash
go get github.com/gbenm/qmap/go
```

The same language with the same results. It reads maps and structs, by their `json` names.
See the [Go guide](https://gbenm.github.io/qmap/docs/go).

```go
query, err := q.Compile(body, qmap.WithSchema(user.Role))
if err != nil {
	http.Error(w, err.Error(), http.StatusBadRequest)
	return
}

product := findProduct(id, query.Includes("provider"))
result, err := query.Apply(product)
```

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

## Why `QUERY` instead of `GET` or `POST`
The HTTP method [`QUERY`](https://www.rfc-editor.org/rfc/rfc10008) (RFC 10008) fits qmap: it's safe, idempotent and
cacheable like `GET`, but the query goes in the body like in `POST`.

If your proxy, CDN or client doesn't support it yet, use `GET` and always encode the query, because `&`, `#`, `%` and `+`
mean something else in a URL:

```javascript
fetch(`/products/1?query=${encodeURIComponent(query)}`)
```

## Queries come from outside
- An invalid query is reported in `errors`, and it's never applied partially.
- There are [limits](https://gbenm.github.io/qmap/docs/create-instance#limits) of length, depth, nodes and operations,
  enabled by default.
- Always use a `schema` if the object has data that the client must not see.

## When to use something else
- To transform JSON inside your own code, use [JSONata](https://jsonata.org) or plain JavaScript.
- For a typed graph across many services, use GraphQL.

## More
- [Documentation](https://gbenm.github.io/qmap/): all the syntax, predefined queries and cache
- [llms.txt](https://gbenm.github.io/qmap/llms.txt): the language in one page, for AI agents
- [Migrate to version 2](https://gbenm.github.io/qmap/docs/migration-v2) ·
  [Documentation of version 1](https://gbenm.github.io/qmap/docs/1.x/intro) (Spanish)
- [Changelog](./packages/engine/CHANGELOG.md)

This repository has both engines and the client. They share the cases in [`spec`](./spec), so they always do the same.
Read [AGENTS.md](./AGENTS.md) before you change something.

## Support the project
If qmap saves you time, you can [buy me a coffee ☕️](https://buymeacoffee.com/gbenm).
