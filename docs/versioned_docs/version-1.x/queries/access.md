---
sidebar_position: 2
---
# Access
Makes the JSON flatter. It's also useful with the functions.
```javascript
const query = `{
    product.name,
    transaction.provider {
        id, name
    }
}`
// the result is
const result = {
    product_name: "...",
    transaction_provider: {
        id: 2,
        name: "test"
    }
}
```
- It accepts any level of access.
- The default name joins the names separated by a dot.
- The keys can have quotes (`""`).
- It works with arrays, e.g.
```javascript
const input = {
    products: [
        { name: "pencil" },
        { name: "paper" },
    ],
    transaction: {
        providers: [
            { id: 1, name: "test" },
        ]
    }
}

const query = `{
    products.name,
    transaction.providers.id
}`

// the result is
const result = {
    products_name: [ 'pencil', 'paper' ],
    transaction_providers_id: [ 1 ]
}
```

Any key can be an array, and there is no limit of arrays. Be careful if you don't want an array of arrays.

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

The data doesn't need to have the same type either (please, don't be scared xD):

```javascript
const input = {
  objects: [
    {
      objects: [
        { value: 10 }, { values: [{ value: 40 }] }
      ]
    },
    { objects: { values:  { value: 30 }  } },
  ]
}

const query = `{
  result: objects.objects.values.value
}` // { "result": [ [ null, [ 40 ] ],30 ]}
```
