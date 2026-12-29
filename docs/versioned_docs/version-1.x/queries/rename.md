---
sidebar_position: 6
---

# Rename
Replaces the default name of a query (in select it's the name of the key, in access it joins the names, and in the
functions it joins the names of the parameters).

```javascript
const query = `{
    alias: "my query" {
        id, name
    },
    other: other."field in".object,
    result: upperCase(text)
}`
```
