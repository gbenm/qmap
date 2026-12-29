---
sidebar_position: 5
---

# On Result

## How it works
Runs queries with the current state of the result as the input. Use it for intermediate values.

## Notation
Put the query for the current result inside `%{}`.

```javascript
const query = `{
    products: products.name,
    products: take(%{products}, @{3})
}`
```

## Works with:
`functions`, `select`, `access`
