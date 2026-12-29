---
sidebar_position: 12
---
# Spread
`...name` copies the definitions of a previous selection. It copies the query, not the data.

```qmap
{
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
}
```

It's the same as:

```qmap
{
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
}
```

If there are many with the same name, it copies the closest one. Use `...&` to search from the start of the query:

```qmap
{
    target { name },
    pub {
        target { other },
        person {
            ...&target
        }
    }
}
```

`person` has `name`.
