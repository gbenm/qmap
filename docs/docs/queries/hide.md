---
sidebar_position: 11
---

# Hidden definitions
`~` declares fields to reuse with [spread](./spread). They aren't in the result.

```javascript
const query = `{
    ~common {
        id, name
    },
    user {
        ...common
    },
    provider {
        ...common, phone
    }
}`
```

The name can't have quotes.
