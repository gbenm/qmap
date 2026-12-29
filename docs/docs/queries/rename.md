---
sidebar_position: 6
---

# Rename
Changes the name in the result. It works with everything that has a value.

```javascript
const query = `{
    title: name,
    "my provider": provider {
        id, name
    },
    city: provider.address.city,
    price: currency(price_cents)
}`
```
