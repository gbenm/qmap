---
sidebar_position: 3
---

# Index select
`#{}` says which fields of an object are needed, but doesn't change the result. It only affects
[includes](../instance#includes).

```qmap
{
  products #{ name }
}
```

The result has the complete `products`, but `includes` answers yes only for `name`, and no for the others, like `id`.

It's useful with [functions](./functions#fields-of-the-argument), because qmap can't know which fields they use. It works
with [select](./select), [access](./access) and [global access](./global-access).
