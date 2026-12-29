---
sidebar_position: 5
---

# On result
`%{}` reads the current result instead of the input.

```javascript
const query = `{
    names: products.name,
    first_names: take(%{names}, 3)
}`
```

- The definitions run in order, so the value must be before.
- It accepts [select](./select), [access](./access) and [functions](./functions).
- Use [exclude](./exclude) to remove a temporary value.
