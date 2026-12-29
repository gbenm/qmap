---
sidebar_position: 2
---

# Create an instance

`qmapCreator` receives what the queries can use. Call it once, when the server starts: it compiles the schemas and the
predefined queries.

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
    functions: undefined,
    schemas: undefined,
    defaultSchema: undefined,
    queries: undefined,
    extends: undefined,
    limits: undefined,
    cache: undefined,
    mode: undefined
})
```

All the options are optional.

## Options

### `functions`
The functions that a query can call.

```javascript
const qmap = qmapCreator({
    functions: {
        upperCase: (text) => text.toUpperCase()
    }
})

qmap("{ upperCase(name) }")
```

A query with an unknown function is an error, and the message has the available ones. More in
[functions](./queries/functions).

### `schemas`
What each role can see. The client can only query over what its schema returns:

```javascript
const qmap = qmapCreator({
  schemas: `{
    admin { ... },
    client {
      transaction { description, amount, date },
      product { name }
    }
  }`
})

qmap(query, { schema: "client" })
```

![The same query with the roles admin and client](/img/demos/schemas.svg)

- The braces around the schemas are required.
- An unknown schema is an error, the data is never returned without a filter.
- Without a schema the data isn't filtered. Use `defaultSchema` to have one by default.
- `qmapCreator` throws an error if the `schemas` or the `queries` are invalid.

A schema is a query, so it can also rename or use functions. The client sees the new names:

```javascript
const qmap = qmapCreator({
  functions: { mask: (card) => `**** ${card.slice(-4)}` },
  schemas: `{
    support { id, card: mask(card_number) }
  }`
})
```

The functions of a schema run only if the query uses their result.

Reuse definitions with [spread](./queries/spread). They must be before, in the same text:

```javascript
const qmap = qmapCreator({
  schemas: `{
    client { transaction, product },
    admin { ...client, provider }
  }`
})
```

### `queries`
Predefined queries, that the client uses by name.

```javascript
const qmap = qmapCreator({
  queries: `{
    compact_transaction {
      description: transaction.description,
      amount: transaction.amount
    }
  }`
})

qmap("compact_transaction")

// a query over the result of the predefined one
qmap("compact_transaction { description }")
```

### `extends`
Reuses the `functions`, `schemas`, `queries`, `limits`, `cache` and `mode` of another instance. The new instance has
priority, and the other one doesn't change.

```javascript
const common = qmapCreator({
  functions: {
    upperCase: (text) => text.toUpperCase()
  }
})

const qmap = qmapCreator({
  extends: common,
  schemas: `{
    client { name, price }
  }`
})

qmap("{ upperCase(name) }", { schema: "client" })
```

A spread only sees the definitions of its own text, not the ones of `extends`.

### `limits`
A short query can be expensive, e.g. with nested [spreads](./queries/spread) or if it goes through a list for each one of
its items with [global access](./queries/global-access). The limits prevent a client from blocking the server.

| Limit | Default | What it counts | If the query exceeds it |
|---|---|---|---|
| `maxLength` | 10 000 | characters of the query | `errors` |
| `maxDepth` | 20 | levels, with the expanded spreads | `errors` |
| `maxNodes` | 1 000 | nodes, with the expanded spreads | `errors` |
| `maxOperations` | 5 000 000 | fields that `apply` processes, with the schema | `apply` throws an error |

```javascript
const qmap = qmapCreator({
  limits: {
    maxNodes: 200,
    maxOperations: Infinity // without limit
  }
})
```

- The others come from `extends`, or are the default ones.
- `maxLength`, `maxDepth` and `maxNodes` don't apply to the `schemas` and `queries`, because the server writes them.

:::caution
A client can ask for the same field many times (`a: items, b: items`), which multiplies the size of the response. If your
objects are big, reduce `maxNodes`.
:::

### `cache`
Saves the compiled queries, see [cache](./cache).

### `mode`
- `"normal"` (default): uses the cache, and compiles the queries that aren't there
- `"only-cache"`: throws an error if the query isn't in the cache
- `"compiler"`: always compiles
