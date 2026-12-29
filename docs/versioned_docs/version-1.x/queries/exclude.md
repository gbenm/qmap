---
sidebar_position: 10
---
# Exclude
Removes values of the result. It's useful with the operator `...`:

```javascript
const query = `{
    ...,
    !serial,
    id: serial
}`
```
Here it's necessary to remove `serial`, because the operator `...` already included it in the result.

- Write it as `!KEY`, where `KEY` is a key of the result (not of the input).
```javascript
const query = `{
    !serial,
    ...,
    id: serial
}` // !serial doesn't change the result

const query = `{
  ...,
  id: product.id,
  !id
}` // the renamed field was removed
```
- The keys can have quotes `""`.

:::caution
**exclude** isn't limited to what `...` adds, it removes any key of the result.
:::
