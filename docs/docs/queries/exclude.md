---
sidebar_position: 10
---
# Exclude
`!` removes a field of the result.

```javascript
const query = `{
    ...,
    !serial,
    id: serial
}`
```

It uses the name in the **result**, and only removes what is before:

```javascript
const query1 = `{
    !serial,
    ...
}` // the result has serial

const query2 = `{
    ...,
    code: product.id,
    !code
}` // the result doesn't have code
```
