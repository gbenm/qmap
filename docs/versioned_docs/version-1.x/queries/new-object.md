---
sidebar_position: 7
---

# New object

Defines a group of queries and gives it a name.

## Notation
Start with a [rename](./rename), and then the queries inside braces `{}`.

```javascript
const query = `{
    NAME: {
        query1,
        query2
    }
}`
```

## Example
With this input:

```javascript
const input = {
    tid: 1920,
    product_id: 200,
    product_name: "My Product"
}
```

And this query:

```javascript
const query = `{
    id: tid,
    product: {
        id: product_id,
        name: product_name
    }
}`
```

The result is:

```javascript
const result = {
    id: 1920,
    product: {
        id: 200,
        name: "My Product"
    }
}
```

:::info
The scope of `new object` is the same as where it's defined, so for the index it's like defining the queries in the same
object. `includes(["tid"])`, `includes(["product_id"])` and `includes(["product_name"])` are `true`, but
`includes(["product"])` is `false`: it's only the name of the group, the query doesn't ask for `product` of the input.
:::
