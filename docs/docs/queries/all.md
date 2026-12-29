---
sidebar_position: 9
---
# All
`...` copies all the fields, to change only some of them.

```javascript
const query = `{
    ...,
    price: currency(price_cents),
    !price_cents
}`
```

The order matters: what is after `...` replaces the copied fields. With a [schema](../create-instance#schemas), it copies
only what the schema allows.
