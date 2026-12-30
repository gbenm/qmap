---
sidebar_position: 6
title: Return fewer tokens from an MCP server
sidebar_label: MCP servers
description: Let AI agents choose the fields that a tool of your MCP server returns, so the response uses less context. With a guide in Go and TypeScript, and a real case.
---

# Return fewer tokens from an MCP server

A tool of an MCP server usually returns the complete objects of an API, and everything goes to the context of the model.
To answer "where did I spend the most?", an agent needs 3 or 4 fields of each transaction, not the ids and the dates of
creation.

With an optional argument, `fields`, the agent asks only for what it needs:

```qmap
{ items { date, amount, merchant } }
```

## Add it to a tool
Declare a schema with all the fields of the response. Don't use `...`, so qmap can find the
[unknown fields](./instance#unknown-fields):

<Languages>

```go
// once, when the server starts
engine, err := qmap.New(qmap.Config{
	Schemas: "{ transactions { items { id, date, amount, merchant, category_id } } }",
})
```

```typescript
import { createQmap } from "@qmap/engine"

// once, when the server starts
const qmap = createQmap({
  schemas: "{ transactions { items { id, date, amount, merchant, category_id } } }"
})
```

</Languages>

Check the query before you read the data, and apply it at the end:

<Languages>

```go
// The tool returns the errors to the agent as text
func getTransactions(month, fields string) (any, error) {
	if fields == "" {
		return findTransactions(month) // the complete response
	}

	query, err := engine.Compile(fields, qmap.WithSchema("transactions"))
	if err != nil {
		return nil, err
	}
	if unknown := query.UnknownFields(); len(unknown) > 0 {
		return nil, errors.New(strings.Join(unknown, "\n"))
	}

	transactions, err := findTransactions(month)
	if err != nil {
		return nil, err
	}
	return query.Apply(transactions)
}
```

```typescript
// The tool returns the errors to the agent as text
async function getTransactions(month: string, fields?: string) {
  if (!fields) {
    return findTransactions(month) // the complete response
  }

  const { errors, unknownFields, apply } = qmap(fields, { schema: "transactions" })
  const mistakes = errors ?? unknownFields
  if (mistakes.length > 0) {
    throw new Error(mistakes.join("\n"))
  }

  return apply(await findTransactions(month))
}
```

</Languages>

If the agent writes a wrong name, it knows how to fix it and calls the tool again:

```text
items.amont doesn't exist. Available: id, date, amount, merchant, category_id
```

## Describe the argument
The description of the argument is all the documentation that the agent reads. Give it an example, the fields, and say
that it's optional:

```text
Optional. The fields to return, to use less context: { items { date, amount, merchant } }.
Available in items: id, date, amount, merchant, category_id. They are plain values, request them without a selection.
Omit it to get everything.
```

The last part of the second line is important: a selection in a plain value, like `date { year }`, returns `null` and
isn't an unknown field.

## A real case: Kakeibo
[Kakeibo](https://kakeibo.galooh.com/) is a personal finance app, by the author of qmap, with a backend in Go. Its MCP
server uses qmap in production since December 2026.

The tool `get_transactions` returns up to 2 000 transactions with 14 fields each. This is the size of the response with
the maximum:

| Fields | Size | Reduction |
|---|---|---|
| All | 824 kB | |
| `date, amount, merchant, category_id` | 230 kB | 72 % |
| `date, amount, merchant` | 124 kB | 85 % |

Reading the JSON, applying the query and writing the JSON again took between 12 and 18 ms. It was measured with synthetic
data that has the shape of the real one. The sizes are bytes, not tokens.

The REST API and the SQL didn't change, because qmap is only in the layer of the MCP server. What they learned:

- **Reject the unknown fields, don't ignore them.** With a `null`, an agent can think that there is no data. In a tool that
  only reads, trying again has no risk.
- **Don't apply the query to an error** of the API, because its message would be lost.
- **Compare the schema with the struct of the response in a test**, so a new field isn't hidden by accident.
