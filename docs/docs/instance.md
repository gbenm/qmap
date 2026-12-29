---
sidebar_position: 3
---

# Use an instance

```javascript
const { errors, includes, apply } = qmap(query, { schema, variables })
```

`qmap` compiles the query of the client. `null`, `undefined`, `""` and `"{}"` mean everything that the schema allows.

| Option | |
|---|---|
| `schema` | which [schema](./create-instance#schemas) limits the query |
| `variables` | values for the [variables](./queries/functions#arguments) of the query |
| `mode` | the [mode](./create-instance#mode) for this query |

## `errors`
The mistakes of the query, or `undefined`. Return them to the client, they say what to change:

```javascript
const { errors } = qmap("{ id, name")
// ['line 1, col 10: unexpected end of query, expected "," or "}"']
```

If there are errors, `apply` throws an error and `includes` returns `false`.

## `includes`
Tells you if the result needs a field of your data. Use it before you fetch the data, to avoid joins, requests and
expensive calculations.

![There is a join only if the query asks for the provider](/img/demos/includes.svg)

```javascript
const { includes, apply } = qmap(req.body, { schema: user.role })

const product = await db.product.find(id, {
  columns: ["id", "name", "price_cents"].filter(column => includes([column])),
  join: { provider: includes(["provider"]) }
})

res.json(apply(product))
```

The argument is the path in **your data**, not in the response:

```javascript
const { includes } = qmap(`{
    title: name,
    products {
        provider { account }
    }
}`)

includes(["name"]) // true, it's used with another name
includes(["title"]) // false, your data doesn't have it
includes(["products", "provider"]) // true, the lists don't count
includes(["products", "provider", "account"]) // true
includes(["products", "provider", "id"]) // false
```

- If it's `false`, you can omit the field: the result will be the same.
- It follows the schema, the [predefined query](./create-instance#queries) and the query of the client, also if they
  rename the fields.
- The arguments of the functions are needed completely. Use [`#{}`](./queries/index-select) if a function only needs
  some fields.
- It's cheap: the needs are calculated once per query, and then each call takes nanoseconds.

:::caution
If you use another `schema` in `apply`, use the same one in `includes`: `includes(["provider"], { schema })`.
:::

## `apply`
Returns the result, the input isn't modified. It accepts an object or a list of objects.

```javascript
const qmap = qmapCreator({
  functions: {
    concat: (...texts) => texts.join("")
  }
})

const { apply } = qmap("{ id, label: concat(id, @separator, name) }", {
  variables: { separator: "@" }
})

apply({ id: 1, name: "test", other: "other" })
// { id: 1, label: '1@test' }
```

The second argument replaces the `schema` or the `variables` only for this call.

### `over`
Path of the value to change, if it's inside of another object. It modifies the object and returns it:

```javascript
const { apply } = qmap("{ id }")

apply({ status: "success", data: { id: 1, name: "test" } }, { over: ["data"] })
// { status: "success", data: { id: 1 } }
```
