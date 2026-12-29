# @qmap/client

Typed client for the APIs that use [qmap](https://github.com/gbenm/qmap). It reads the text of the query to know the type
of the response, without code generation.

```typescript
import { createClient } from "@qmap/client"

const api = createClient<{ "/products/:id": Product }, { currency: string }>({ baseUrl: "https://api.example.com" })

const product = await api("/products/:id", "{ name, price: currency(price_cents) }", { params: { id: 1 } })
//    ^ { name: string, price: string }
```

[Documentation](https://gbenm.github.io/qmap/docs/client) · [Buy me a coffee ☕️](https://buymeacoffee.com/gbenm)
