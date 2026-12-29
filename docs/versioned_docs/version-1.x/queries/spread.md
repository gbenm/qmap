---
sidebar_position: 12
---
# Spread
This operator doesn't change the JSON, it only reuses declarations.

```javascript
const query = `{
    user {
        id,
        name,
        account {
            id
        }
    },
    professor {
        ...user,
        classes
    },
    account {
        ...user.account,
    }
}`
```
It's the same as:
```javascript
const query = `{
    user {
        id,
        name,
        account {
            id
        }
    },
    professor {
        id,
        name,
        account {
            id
        },
        classes
    },
    account {
        id
    }
}`
```

It copies according to the scope: if there is a near parent with that path and another one at the start of the query, it
copies the nearest one. Use `&` to start from the root of the query.
```javascript
const query = `{
    target { name },
    pub {
        target {
            other
        },
        person {
            ...&target
        }
    }
}`
```
It's equivalent to:
```javascript
const query = `{
    target { name },
    pub {
        target {
            other
        },
        person {
            name
        }
    }
}`
```
