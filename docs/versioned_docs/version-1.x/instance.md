---
sidebar_position: 3
---

# The instance
`qmapCreator` returns it. It compiles the query and returns helper functions.

## Args
```javascript
function qmap(query, options) {
    //
}
```
### `query`
The string with your query. It can also be `null` or `undefined`, which mean no transformation (like `""` and `"{}"`).

### `options`
An optional object with the default `schema` and `variables` (you can override both). **schema** says which of the
[schemas](./create-instance#schemas) filters the information, and **variables** has the values of the variables of the
[functions](./queries/functions).

:::caution Important
If you override the `schema` in `apply`, override it in `includes` too, otherwise they will work differently.
:::

## Result
```javascript
const qmap = qmapCreator()

const { errors, apply, includes } = qmap(`{
    [ upperCase(products.name) ],
    transaction.providers.id,
    take([ currency([ add(ids, @offset) ]) ], @quantity)
}`, {
  variables: {
    quantity: 1,
    offset: 300,
  }
})
```

The function returns an object with `errors`, `apply` and `includes`.

### `errors`
An array with the errors of the query, or `undefined` if there are none.
```javascript
import { qmapCreator } from "@qmap/engine"
const qmap = qmapCreator()
const { errors } = qmap("{ id, name }")
```
### `includes`
Tells you if the `path` (where a value is in the JSON) should be added. It respects the `schemas` and `queries` of
`qmapCreator`: if the schema or the predefined query don't have the field, the result is `false`, even if the query asks
for it. The optional second parameter overrides the schema. If you override the `schema` in `apply`, do it in `includes`
too.

```javascript
import { qmapCreator } from "@qmap/engine"
const qmap = qmapCreator()

const { includes } = qmap(`{
    product {
        provider {
            account
        }
    }
}`)

// an array with the path of the field
includes(["product"]) // true
includes(["product", "provider"]) // true
includes(["product", "provider", "account"]) // true
includes(["product", "provider", "id"]) // false
```

:::info
`includes` uses an index created when the query is compiled. If there are `schemas` or `queries`, it looks first in the
index of the schema, then in the one of the predefined query, and at the end in the one of the current query.
:::

:::note
Use this function to do work only when it's needed, for example to add a join. It changes the approach when there are
many levels of access to the information.
:::

### `apply`
Transforms the JSON. The first argument is the JSON, and the second one (optional) has the options: the variables, the
`schema` to override (do it in both, `apply` and `includes`) and where to apply the transformations.

:::note
The variables can have any type of data.
:::

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
  functions: {
    concat: (...strs) => strs.join("")
  },
  schemas: `{
    user {
      name
    }
  }`
})

const { apply } = qmap(`{
  id,
  name,
  label: concat(id, @separator, name)
}`, {
  variables: {
    separator: "@"
  }
})

const input = {
    id: 1,
    name: "test",
    other: "other"
}

const result = apply(input)
// result is { id: 1, name: 'test', label: '1@test' }

const otherResult = apply(input, {
  schema: "user",
  variables: {
    separator: "-"
  }
})
// result is { id: null, name: 'test', label: '-test' }
```

#### `over` option
An array of strings with the path of the value to transform. For example, `["request", "data"]` applies the query to
`input.request.data`.

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator()

const { apply } = qmap(`{
  id,
  name,
}`)

const input = {
  status: "success",
  data: {
    id: 1,
    name: "test",
    other: "other"
  }
}

const result = apply(input, { over: ["data"] })
// result is { data: { id: 1, name: 'test' } }

```
