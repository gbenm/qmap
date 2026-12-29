---
sidebar_position: 1
---
# Select
Choose the fields of the result.

```qmap
{
    id,
    description,
    provider {
        name
    },
    "an extra field"
}
```

- Without a selection, the field is returned complete.
- If the field is a list, the selection applies to each item.
- A missing field is `null`. The server can [know which ones don't exist](../instance#unknown-fields).
- Separate the fields with `,` or `;`.
- `provider {}` is an error.
- A name that doesn't match `[a-zA-Z_$][a-zA-Z0-9_$]*` needs quotes, e.g. `"value 1"`.
- The comments are like in JavaScript: `// text` and `/* text */`.
