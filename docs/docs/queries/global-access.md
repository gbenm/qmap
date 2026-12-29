---
sidebar_position: 8
---

# Global access
`&.` reads from the start of the input, to move a value to an inner level.

```json title="Input"
{
    "provider": {
        "id": 10,
        "name": "TheOne"
    },
    "transaction": {
        "id": 100,
        "product_name": "Pants"
    }
}
```

```qmap
{
    transaction {
        id,
        product_name,
        provider: &.provider.name
    }
}
```

```json title="Result"
{
    "transaction": {
        "id": 100,
        "product_name": "Pants",
        "provider": "TheOne"
    }
}
```

- After `&.` it's like [access](./access), and it can also be an argument of a [function](./functions).
- If the input is a list, it starts in the current item.
