---
sidebar_position: 7
---

# Client for TypeScript

```bash
npm install @qmap/client
```

The query is the same text that the server reads. TypeScript reads it too, so the response has its type without code
generation:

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
// { name: string, price: string, provider: { name: string } | null }
```

The mistakes appear in the editor:

```typescript
api("/products", "{ nam }") // The field "nam" doesn't exist
api("/products", "{ curency(price_cents) }") // The function "curency" doesn't exist
api("/products/:id", "{ name }") // params is missing
```

## Functions that depend on their argument
```typescript
import { Argument, Item } from "@qmap/client"

interface Functions {
  currency: string
  take: Argument // the same type of its first argument
  first: Item // an item of its first argument
}

const products = await api("/products", "{ name, related: take(related, 3) { name } }")
```

## Options
| Option | |
|---|---|
| `baseUrl` | start of all the URLs |
| `method` | `"QUERY"` by default, `"GET"` or `"POST"` |
| `queryParam` | name of the query in the URL with `"GET"`, `"query"` by default |
| `headers` | for all the requests |
| `fetch` | another implementation of `fetch` |

Each request also accepts `headers` and `signal`.

If the response isn't successful, it throws a `RequestError` with the `status` and the `errors` of the query. The server
must send them as `{ errors }`.

## Limits of the types
- Write the query in the call, or in a `const`. If it's a `string`, the result is `unknown`.
- With `%{}`, `~name`, `...name`, comments, escaped quotes or a predefined query, the result is also `unknown`: it's
  better than a wrong type. The request works.
- `Routes` has what the role can see. A field that the schema hides is `null` in the response.
- It reads queries of up to about 950 characters. For a longer one, use `query as string` and the result is `unknown`.
- It works with TypeScript 4.6 or later.
