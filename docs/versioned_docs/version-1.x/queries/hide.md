---
sidebar_position: 11
---

# Hide nodes
They don't affect the result or the index, their only purpose is to have queries to reuse.

## Notation
Start the name with `~`. **`""` isn't valid** for the name of these nodes.

```javascript
const query = `{
    ~common {
        id, name
    },
    user {
        ...common
    }
}`
```
:::note
The example uses [spread](./spread).
:::
