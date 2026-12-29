---
sidebar_position: 9
---
# Include All

```javascript
const query = `{
    ...
}`
```
This operator copies all the values of the input to the result. It's useful when you don't want to filter the
information, only to change some values.

```javascript
const query = `{
    ...,
    upperCase(name)
}`
```
