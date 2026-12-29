---
sidebar_position: 2
---

# Create an instance

`qmapCreator` receives an optional object to extend what the instance can do.

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
    extends: undefined,
    functions: undefined,
    schemas: undefined,
    queries: undefined,
    cache: undefined,
    mode: undefined
})
```

## Options

### `functions`
The functions that the query can use.

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
    functions: {
        upperCase: (str) => str.toUpperCase()
    }
})
```
Then use it like this:
```javascript
const query = `{
    upperCase(name)
}`
```

:::caution Undeclared function
If the function isn't declared, your application gets an error at runtime (unless a parent declares it, see
[extends](#extends)).
:::

### `schemas`
A service with many authorization levels can end with conditionals that choose the data for each role, so a new role
means changing the code of the endpoint. With **qmap** the question isn't what each user can see, but what the query
wants: the conditionals change from **"does the role have access to this?"** to **"is this included in the query?"**.
The library filters the information with what you declare (see [includes](./instance#includes)).

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
  schemas: `{
    admin {
      transaction, product, provider
    },
    client {
      transaction {
        description, amount, date
      },
      product {
        name
      }
    }
  }`
})
```

:::info `{}`
Don't forget the braces around the `schemas`.
:::

In this example the administrator can query everything in **transaction**, **product** and **provider**. The client only
sees **transaction** and **product**, and not all their fields: **description, amount and date** of **transaction**, and
**name** of **product**.

Choose the `schema` when you compile the query:
```javascript
qmap(query, {
    schema: "admin"
})
```

Use `spread` to reuse the repeated parts:

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
  schemas: `{
    client {
      transaction,
      product
    },
    admin {
      ...client,
      provider
    }
  }`
})
```

Here the client has full access to **transaction** and **product**. The administrator has them too, so the `spread`
operator copies what was already defined (it must be declared before). `spread` only works in the scope of the query (the
string), so even with `extends` it can't use the `schemas` or `queries` of the parent.

### `queries`
Predefined transformations of the JSON, which the query of the client can modify.

```javascript
import { qmapCreator } from "@qmap/engine"

const qmap = qmapCreator({
  queries: `{
    compact_transaction {
      description: transaction.description,
      amount: transaction.amount,
    }
  }`
})
```

:::info `{}`
Don't forget the braces around the `queries`.
:::

The queries compiled with the function `qmap` can use the name `compact_transaction`.

```javascript
qmap("compact_transaction")
// it's equivalent to
qmap(`{
    description: transaction.description,
    amount: transaction.amount,
}`)
```

To transform the result of the predefined query:
```javascript
qmap(`compact_transaction {
    description
}`)
```

### `extends`
Reuses the `functions`, `queries` and `schemas` of other instances. What the current instance defines replaces what it
inherits (only for the new instance).

```javascript
import { qmapCreator } from "@qmap/engine"

const qmapCommon = qmapCreator({
  functions: {
    concat(...strs) {
      return strs.join("")
    },
    take(list, n) {
      return list.slice(0, n)
    },
    upperCase(str) {
      return str.toUpperCase()
    }
  }
})

const qmap = qmapCreator({
  extends: qmapCommon,
  schemas: `{
    admin {
      ... // can query everything
      // not defining it is also possible
    },
    client {
      name,
      price
    }
  }`
})
```

So this is valid:
```javascript
qmap(`{
    concat(name, id)
}`)
```

:::note
`qmapCreator` compiles the `schemas` and the `queries` when you call it, and the instance doesn't compile them again. So
call `qmapCreator` where it only runs once.
:::

### `mode`
How the instance and its children work (they can override it):
- `"only-cache"` throws an error if the query isn't in the cache
- `"normal"` **(default)** uses the cache if it has the query, otherwise it compiles the query and saves it. Without a
  cache it works like `"compiler"`
- `"compiler"` always compiles the query

### `cache`
The cache (a `CacheStore`) for the current instance and its children (they can override it), see
[compiler cache](./cache).
