---
sidebar_position: 3
---

# Index select

## Notation
Use `#{}` instead of `{}` around the selection.
```javascript
const query = `{
    product #{
        id, name
    },
    product.provider #{
        id, name
    },
}`
```

## How it works
It doesn't select the fields, so the result is the same as not listing them, but it changes the index.

```javascript
const query1 = `{
    product #{
        id, name
    }
}`

const query2 = `{
    product
}`

const query3 = `{
    product {
        id, name
    }
}`
```

With `apply`, the result of `query1` and `query2` is exactly the same. With `includes`, `query1` gives the same results as
`query3`.

## Works with:
`access` and `select`, with the same notation.

## Example
### Data
```javascript
const input = {
    products: [
        { id: 1, name: "product 1" },
        { id: 2, name: "product 2" },
        { id: 3, name: "product 3" }
    ]
}
```
### Query
```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator()

const executors = qmap(`{
    products #{
        name
    }
}`)
```

### Result
```javascript
const result = executors.apply(input)
// result == input
```

### The index
This is what changes: `name` is included, and any other field gives `false`.
```javascript
executors.includes(["products", "name"]) // true
executors.includes(["products", "id"]) // false
executors.includes(["products", "any"]) // false
```
