---
sidebar_position: 10
---
# Exclude
`!` removes a field of the result.

```qmap
{
    ...,
    !serial,
    id: serial
}
```

It uses the name in the **result**, and only removes what is before:

```qmap
{
    !serial,
    ...
}
```

The result has `serial`, because `...` is after. But here it doesn't have `code`:

```qmap
{
    ...,
    code: product.id,
    !code
}
```
