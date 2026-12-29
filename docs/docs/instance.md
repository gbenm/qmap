---
sidebar_position: 3
---

# Use an instance

<Languages>

```go
query, err := engine.Compile(body, qmap.WithSchema(user.Role), qmap.WithVariables(variables))
```

```typescript
const { errors, includes, apply } = qmap(body, { schema: user.role, variables })
```

</Languages>

It compiles the query of the client. An empty query, or `{}`, means everything that the schema allows.

| Option | |
|---|---|
| schema | which [schema](./create-instance#schemas) limits the query |
| variables | values for the [variables](./queries/functions#arguments) of the query |
| mode | the [mode](./create-instance#mode) for this query |

## Errors
The mistakes of the query. Return them to the client, they say what to change:

<Languages>

```go
_, err := engine.Compile("{ id, name")

var queryError *qmap.QueryError
if errors.As(err, &queryError) {
	// a response 400 with queryError.Errors
	// [line 1, col 10: unexpected end of query, expected "," or "}"]
}
```

```typescript
const { errors } = qmap("{ id, name")

if (errors) {
  // a response 400 with errors
  // ['line 1, col 10: unexpected end of query, expected "," or "}"']
}
```

</Languages>

A wrong option is a mistake of the server, so it isn't there:

| | Go | TypeScript |
|---|---|---|
| Unknown schema | `qmap.ErrSchemaNotFound` | throws an `Error` |
| Missing in the cache, with the mode only cache | `qmap.ErrCacheMiss` | throws an `Error` |

In TypeScript, if you ignore the `errors`, `apply` throws an error and `includes` returns `false`.

## Unknown fields
A field that the schema doesn't have is `null` in the result, it isn't an error: the same query works for many roles. But a
person or an AI agent could think that there is no data. The unknown fields tell you which ones they are:

<Languages>

```go
engine, err := qmap.New(qmap.Config{Schemas: "{ agent { items { date, amount } } }"})
if err != nil {
	return err
}

query, err := engine.Compile("{ items { date, amont } }", qmap.WithSchema("agent"))
if err != nil {
	return err
}

query.UnknownFields()
// [items.amont doesn't exist. Available: date, amount]
```

```typescript
const qmap = createQmap({ schemas: "{ agent { items { date, amount } } }" })

const { unknownFields } = qmap("{ items { date, amont } }", { schema: "agent" })
// ["items.amont doesn't exist. Available: date, amount"]
```

</Languages>

You decide what to do with them: an error before you read the data, or the result with the messages next to it.

- It compares the query with the schema and doesn't need the data, so a list without items isn't a problem.
- A field that the role can't see has the same message as one that doesn't exist.
- It can't check what a schema has with `...`, or a field that is in the schema without a selection: `provider` accepts
  any field inside, `provider { name }` only accepts `name`.
- A wrong name in an exclusion, like `!amont`, is also there.

## Includes
Tells you if the result needs a field of your data. Use it before you fetch the data, to avoid joins, requests and
expensive calculations.

![There is a join only if the query asks for the provider](/img/demos/includes.svg)

<Languages>

```go
query, err := engine.Compile(body, qmap.WithSchema(user.Role))
if err != nil {
	return err
}

product, err := findProduct(id, query.Includes("provider"))
if err != nil {
	return err
}

result, err := query.Apply(product)
```

```typescript
const { includes, apply } = qmap(body, { schema: user.role })

const product = await findProduct(id, {
  withProvider: includes(["provider"])
})

const result = apply(product)
```

</Languages>

The argument is the path in **your data**, not in the response. With this query:

```qmap
{
  title: name,
  products {
    provider { account }
  }
}
```

| Path | | |
|---|---|---|
| `name` | yes | it's used with another name |
| `title` | no | your data doesn't have it |
| `products`, `provider` | yes | the lists don't count |
| `products`, `provider`, `account` | yes | |
| `products`, `provider`, `id` | no | |

- If the answer is no, you can omit the field: the result will be the same.
- It follows the schema, the [predefined query](./create-instance#queries) and the query of the client, also if they
  rename the fields.
- The arguments of the functions are needed completely. Use [`#{}`](./queries/index-select) if a function only needs
  some fields.
- It's cheap: the needs are calculated once per query, and then each call takes nanoseconds.

## Apply
Returns the result, the input isn't modified. It accepts an object or a list of objects.

<Languages>

```go
query, err := engine.Compile("{ id, label: concat(id, @separator, name) }", qmap.WithVariables(map[string]any{
	"separator": "@",
}))
if err != nil {
	return err
}

result, err := query.Apply(map[string]any{"id": 1, "name": "test", "other": "other"})
// in JSON: {"id":1,"label":"1@test"}
```

```typescript
const { apply } = qmap("{ id, label: concat(id, @separator, name) }", {
  variables: { separator: "@" }
})

apply({ id: 1, name: "test", other: "other" })
// { id: 1, label: "1@test" }
```

</Languages>

In Go the result is a `*qmap.Object`, or a `[]any` with them. Convert it to JSON as it is, with the fields in the order of
the query, or read it with `object.Get("name")` and `object.All()`.

If the data is inside of another object, say where. That object **is modified** and returned:

<Languages>

```go
query, err := engine.Compile("{ id }")
if err != nil {
	return err
}

response := map[string]any{"status": "success", "data": product}
result, err := query.ApplyOver(response, "data")
// in JSON: {"data":{"id":1},"status":"success"}
```

```typescript
const { apply } = qmap("{ id }")

apply({ status: "success", data: product }, { over: ["data"] })
// { status: "success", data: { id: 1 } }
```

</Languages>
