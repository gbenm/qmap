---
sidebar_position: 8
---

# Global Access

Runs queries on the root of the input, to move information from the top level to the inner levels.

## Notation
Start with `&.` and continue like in [access](./access).

```javascript
const query = `{
    product {
        id,
        name,
        &.provider.name
    }
}`
```

## Valid in:
- `select` and `access`
- arguments of a `function`
- `rename`

## Example
With this input:

```javascript
const input = {
    provider: {
        id: 10,
        name: "TheOne"
    },
    transaction: {
        id: 100,
        product_id: 19,
        product_name: "Pants"
    }
}
```

And this query:

```javascript
const query = `{
    transaction {
        id,
        product: {
            id: product_id,
            name: product_name,
            provider: &.provider.name
        }
    }
}`
```

The result is:

```javascript
const result = {
    transaction: {
        id: 100,
        product: {
            id: 19,
            name: 'Pants',
            provider: 'TheOne'
        }
    }
}
```

### Why a [new object query](./new-object)?
You may wonder why not use [select](./select) to name the group. The input doesn't have the key `product`, so with
`select` the result would be:

```javascript
const result = {
    transaction: {
        id: 100,
        product: null
    }
}
```

There is no field `product` to select from, so the value is `null`.

:::note
Another problem of using select is that it adds to the index fields that it shouldn't have.
:::
