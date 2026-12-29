---
sidebar_position: 12
---
# Spread
`...name` copies the definitions of a previous selection. It copies the query, not the data.

```javascript
const query = `{
    user {
        id,
        name,
        account { id }
    },
    professor {
        ...user,
        classes
    },
    account {
        ...user.account
    }
}`
```

It's the same as:

```javascript
const query = `{
    user {
        id,
        name,
        account { id }
    },
    professor {
        id,
        name,
        account { id },
        classes
    },
    account {
        id
    }
}`
```

If there are many with the same name, it copies the closest one. Use `...&` to search from the start of the query:

```javascript
const query = `{
    target { name },
    pub {
        target { other },
        person {
            ...&target
        }
    }
}` // person has name
```
