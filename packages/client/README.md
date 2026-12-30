# @qmap/client

![NPM](https://img.shields.io/npm/l/@qmap/client)
![npm](https://img.shields.io/npm/v/@qmap/client)

Typed client for APIs that use [qmap](https://github.com/gbenm/qmap). It reads the text of the query to infer the type of the response, without code generation.

## Install

```bash
npm install @qmap/client
```

## Quick start

The query is the same text that the server reads. TypeScript reads it too, so the response is typed without code generation:

```typescript
import { createClient } from "@qmap/client"

interface Product {
  id: number
  name: string
  price_cents: number
  provider: { id: number, name: string } | null
}

// the complete response of each path
interface Routes {
  "/products": Product[]
  "/products/:id": Product
}

// what the functions of the server return
interface Functions {
  currency: string
}

const api = createClient<Routes, Functions>({ baseUrl: "https://api.example.com" })

const product = await api("/products/:id", "{ name, price: currency(price_cents), provider { name } }", {
  params: { id: 1 }
})
//    ^ { name: string, price: string, provider: { name: string } | null }
```

### Functions that depend on their argument

```typescript
import { Argument, Item } from "@qmap/client"

interface Functions {
  currency: string
  take: Argument // the same type as its first argument
  first: Item // an item of its first argument
}

const products = await api("/products", "{ name, related: take(related, 3) { name } }")
```

## Mistakes caught in the editor

```typescript
api("/products", "{ nam }") // The field "nam" doesn't exist
api("/products", "{ curency(price_cents) }") // The function "curency" doesn't exist
api("/products/:id", "{ name }") // params is missing
```

## Options

| Option | Description |
|---|---|
| `baseUrl` | Start of all the URLs |
| `method` | `"QUERY"` by default, or `"GET"` / `"POST"` |
| `queryParam` | Name of the query parameter when using `"GET"` (`"query"` by default) |
| `headers` | Default headers for all requests |
| `fetch` | Custom `fetch` implementation |

Each request also accepts per-call `headers` and `signal`.

## Server errors

If the response isn't successful, `api(...)` throws a `RequestError` with the HTTP `status` and the query `errors` (expected from the server as `{ errors }`).

[Documentation](https://gbenm.github.io/qmap/docs/client) · [Buy me a coffee ☕️](https://buymeacoffee.com/gbenm)
