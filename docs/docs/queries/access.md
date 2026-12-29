---
sidebar_position: 2
---
# Access
Read an inner field to get a flat result.

```javascript
const query = `{
    product.name,
    transaction.provider {
        id, name
    }
}`

const result = {
    product_name: "...",
    transaction_provider: {
        id: 2,
        name: "test"
    }
}
```

- The default name joins the fields with `_`. Use [rename](./rename) to change it.
- It accepts any number of levels, and names with quotes.

## Lists
It reads each item of a list:

```javascript
const input = {
    products: [
        { name: "pencil" },
        { name: "paper" },
    ]
}

const query = `{
    products.name
}`

const result = {
    products_name: [ 'pencil', 'paper' ]
}
```

A list inside of another one gives a list of lists:

```javascript
const input = {
  objects: [
    { id: 1, objects: [{ value: 10 }, { value: 15 }] },
    { id: 2, objects: [{ value: 20 }, { value: 25 }] },
  ]
}

const query = `{
  result: objects.objects.value
}` // { result: [ [ 10, 15 ], [ 20, 25 ] ] }
```
