---
sidebar_position: 7
---

# New object
Groups fields in an object that the input doesn't have.

```json title="Input"
{
    "tid": 1920,
    "product_id": 200,
    "product_name": "My Product"
}
```

```qmap
{
    id: tid,
    product: {
        id: product_id,
        name: product_name
    }
}
```

```json title="Result"
{
    "id": 1920,
    "product": {
        "id": 200,
        "name": "My Product"
    }
}
```

:::caution
The `:` is important. `product { ... }` selects a field `product` of the input, and `product: { ... }` creates it.
:::

For [`includes`](../instance#includes), the fields are the ones of the input: `includes(["product_id"])` is `true` and
`includes(["product"])` is `false`.
