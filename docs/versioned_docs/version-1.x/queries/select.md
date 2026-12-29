---
sidebar_position: 1
---
# Select
```javascript
const query = `{
    id,
    description,
    provider {
        name
    },
    "an extra field"
}`
```
Chooses the information of the result. If a key of the selection doesn't exist, its value is `null`.

- There is no limit of nested selections.
- A key without a selection returns all its information, without changes.
- The braces can't be empty: `provider {}` is an error.
- If the value of the key is an array, the selection is applied to its items.
- The keys without quotes must match the regular expression `[a-zA-Z_$][a-zA-Z0-9_$]*`.
- If a key doesn't match it, write it with quotes (`""`), for example `"value 1"`.
