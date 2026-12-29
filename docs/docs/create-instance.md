---
sidebar_position: 2
---

# Create an instance

Declare what the queries can use. Do it once, when the server starts: it compiles the schemas and the predefined queries,
and it's an error if they are invalid. All the options are optional.

<Languages>

```go
engine, err := qmap.New(qmap.Config{
	Functions:     map[string]qmap.Function{},
	Schemas:       "{ client { id } }",
	DefaultSchema: "client",
	Queries:       "{ compact { id } }",
	Extends:       nil,
	Limits:        qmap.Limits{},
	Cache:         nil,
	Mode:          qmap.ModeNormal,
})
```

```typescript
import { createQmap } from "@qmap/engine"

const qmap = createQmap({
  functions: {},
  schemas: "{ client { id } }",
  defaultSchema: "client",
  queries: "{ compact { id } }",
  extends: undefined,
  limits: {},
  cache: undefined,
  mode: "normal"
})
```

</Languages>

## Functions
What a query can call, like `{ upperCase(name) }`:

<Languages>

```go
engine, err := qmap.New(qmap.Config{
	Functions: map[string]qmap.Function{
		"upperCase": func(args ...any) (any, error) {
			text, _ := args[0].(string)
			return strings.ToUpper(text), nil
		},
	},
})
```

```typescript
const qmap = createQmap({
  functions: {
    upperCase: (text: string | null) => text?.toUpperCase()
  }
})
```

</Languages>

A query with an unknown function is an error, and the message has the available ones. More in
[functions](./queries/functions).

## Schemas
What each role can see. The client can only query over what its schema returns:

<Languages>

```go
engine, err := qmap.New(qmap.Config{
	Schemas: `{
		admin { ... },
		client {
			transaction { description, amount, date },
			product { name }
		}
	}`,
})

query, err := engine.Compile(body, qmap.WithSchema("client"))
```

```typescript
const qmap = createQmap({
  schemas: `{
    admin { ... },
    client {
      transaction { description, amount, date },
      product { name }
    }
  }`
})

const { errors, includes, apply } = qmap(body, { schema: "client" })
```

</Languages>

![The same query with the roles admin and client](/img/demos/schemas.svg)

- The braces around the schemas are required.
- An unknown schema is an error, the data is never returned without a filter.
- A field that isn't in the schema is `null`, and it's in the [unknown fields](./instance#unknown-fields).
- Without a schema the data isn't filtered. Use the default schema to have one always.

A schema is a query, so it can also rename or use functions. The client sees the new names:

```qmap
{
  support { id, card: mask(card_number) }
}
```

The functions of a schema run only if the query uses their result.

Reuse definitions with [spread](./queries/spread). They must be before, in the same text:

```qmap
{
  client { transaction, product },
  admin { ...client, provider }
}
```

## Queries
Predefined queries, that the client uses by name.

<Languages>

```go
engine, err := qmap.New(qmap.Config{
	Queries: `{
		compact_transaction {
			description: transaction.description,
			amount: transaction.amount
		}
	}`,
})

query, err := engine.Compile("compact_transaction")

// a query over the result of the predefined one
query, err = engine.Compile("compact_transaction { description }")
```

```typescript
const qmap = createQmap({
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

</Languages>

## Extends
Reuses the functions, schemas, queries, limits, cache and mode of another instance. The new instance has priority, and the
other one doesn't change.

<Languages>

```go
common, err := qmap.New(qmap.Config{
	Functions: map[string]qmap.Function{"upperCase": upperCase},
})

engine, err := qmap.New(qmap.Config{
	Extends: common,
	Schemas: "{ client { name, price } }",
})

query, err := engine.Compile("{ upperCase(name) }", qmap.WithSchema("client"))
```

```typescript
const common = createQmap({
  functions: { upperCase }
})

const qmap = createQmap({
  extends: common,
  schemas: "{ client { name, price } }"
})

qmap("{ upperCase(name) }", { schema: "client" })
```

</Languages>

A spread only sees the definitions of its own text, not the ones of the other instance. The default schema isn't inherited.

## Limits
A short query can be expensive, e.g. with nested [spreads](./queries/spread) or if it goes through a list for each one of
its items with [global access](./queries/global-access). The limits prevent a client from blocking the server.

| Limit | Default | What it counts | If the query exceeds it |
|---|---|---|---|
| length | 10 000 | characters of the query | it's an error of the query |
| depth | 20 | levels, with the expanded spreads | it's an error of the query |
| nodes | 1 000 | nodes, with the expanded spreads | it's an error of the query |
| operations | 5 000 000 | fields that `apply` processes, with the schema | `apply` fails |

<Languages>

```go
engine, err := qmap.New(qmap.Config{
	Limits: qmap.Limits{
		MaxNodes:      200,
		MaxOperations: -1, // without limit
	},
})
```

```typescript
const qmap = createQmap({
  limits: {
    maxNodes: 200,
    maxOperations: Infinity // without limit
  }
})
```

</Languages>

- The others come from the extended instance, or are the default ones.
- The length, depth and nodes don't apply to the schemas and the predefined queries, because the server writes them.

:::caution
A client can ask for the same field many times (`a: items, b: items`), which multiplies the size of the response. If your
objects are big, reduce the limit of nodes.
:::

## Cache
Saves the compiled queries, see [cache](./cache).

## Mode
How to use the cache. It can also be chosen for a single query.

| Go | TypeScript | |
|---|---|---|
| `qmap.ModeNormal` | `"normal"` | the default one: reads the cache, and compiles the queries that aren't there |
| `qmap.ModeOnlyCache` | `"only-cache"` | it's an error if the query isn't in the cache |
| `qmap.ModeAlwaysCompile` | `"always-compile"` | doesn't read the cache |
