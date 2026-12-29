---
sidebar_position: 3
---

# Index select
`#{}` says which fields of an object are needed, but doesn't change the result. It only affects
[`includes`](../instance#includes).

```javascript
const { includes, apply } = qmap(`{
    products #{ name }
}`)

includes(["products", "name"]) // true
includes(["products", "id"]) // false

apply({ products: [{ id: 1, name: "pencil" }] })
// { products: [{ id: 1, name: "pencil" }] }
```

It's useful with [functions](./functions#fields-of-the-argument), because qmap can't know which fields they use. It works
with [select](./select), [access](./access) and [global access](./global-access).
