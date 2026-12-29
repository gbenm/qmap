---
sidebar_position: 2
---
# Access
Read an inner field to get a flat result.

```qmap
{
    product.name,
    transaction.provider {
        id, name
    }
}
```

```json title="Result"
{
    "product_name": "...",
    "transaction_provider": {
        "id": 2,
        "name": "test"
    }
}
```

- The default name joins the fields with `_`. Use [rename](./rename) to change it.
- It accepts any number of levels, and names with quotes.

## Lists
It reads each item of a list:

```json title="Input"
{
    "products": [
        { "name": "pencil" },
        { "name": "paper" }
    ]
}
```

```qmap
{
    products.name
}
```

```json title="Result"
{
    "products_name": [ "pencil", "paper" ]
}
```

A list inside of another one gives a list of lists:

```json title="Input"
{
  "objects": [
    { "id": 1, "objects": [{ "value": 10 }, { "value": 15 }] },
    { "id": 2, "objects": [{ "value": 20 }, { "value": 25 }] }
  ]
}
```

```qmap
{
  result: objects.objects.value
}
```

```json title="Result"
{ "result": [[10, 15], [20, 25]] }
```
