# @qmap/engine

Let the clients of your REST API choose the fields they get, without losing control of what they can see.

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
  functions: { currency: (cents) => `$${(cents / 100).toFixed(2)}` },
  schemas: "{ client { name, price_cents, provider { name } } }"
})

const { errors, includes, apply } = qmap("{ name, price: currency(price_cents) }", { schema: "client" })

includes(["provider"]) // false, the join isn't needed
apply({ id: 1, name: "Pencil", price_cents: 250 }) // { name: "Pencil", price: "$2.50" }
```

[Documentation](https://gbenm.github.io/qmap/) · [Repository](https://github.com/gbenm/qmap) ·
[Buy me a coffee ☕️](https://buymeacoffee.com/gbenm)
