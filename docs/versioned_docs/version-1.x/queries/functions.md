---
sidebar_position: 4
---

# Functions
Declare them in `qmapCreator`, then use their name in the query. The name must be a valid identifier, `""` isn't allowed
for the name of a function.

## In general

-   The name of the key in the result joins the names of the arguments.

-   The functions use the values of the input (not the values of the result).
    ```javascript
    const query = `{
        toString(id)
    }`
    ```

-   They can be composed.
    ```javascript
    const query = `{
        upperCase(fullname(first_name, last_name)),
    }`
    ```
-   They can use variables (`""` isn't allowed for the name of a variable). Send their values with `qmap` or `apply`.
    ```typescript
    const query = `{
        take(members, @quantity)
    }`

    qmap(query, {
        variables: {
            quantity: 5
        }
    })
    ```

:::info
The variables start with an `@`, followed by an identifier. They **can't** use quotes `""`.
:::

-   They can use numbers, strings and booleans with the notation `@{*}` (only valid in the functions).
    ```typescript
    const query = `{
        take(members, @{3}),
        parents: filterBy(members, @{"isParent"}, @{true})
    }`

    qmap(query)
    ```

-   They can be used in a selection, but then they only see the information of that key of the input. **select** and
    **access** can also be arguments.
    ```javascript
    const query = `{
        product {
            upperCase(provider.name)
        },
        transaction {
            calcTotal(products {
                price
            })
        }
    }`
    ```

-   The developer must handle the errors of the functions, because `apply` could fail. The arguments can be `null`.

-   The output of the function isn't transformed, so it can return `undefined`.

-   The functions must be synchronous.


## Return value of the function
You can modify what a function returns, to make the query faster or easier to read.

:::caution
The changes to the return value don't affect the [index](../instance#includes).
:::

### Optimization
A selection on an array is applied to each item. This matters if the function reduces the number of items, for example:

```javascript
function execute(query) {
    const { apply } = qmap(query)

    apply(input)
}

execute(`{
    take(products { name }, @{10})
}`) // 214.7 ms on average (300,000 items)

// vs

execute(`{
    take(products, @{10}) { name }
}`) // 0.1 ms on average (300,000 items)
```

Selecting the "name" of 300,000 items and taking 10 isn't the same as taking 10 of 300,000 and selecting only their
"name".

### Style
```javascript
const query = `{
    take(products { name, provider { name } }, @{10})
}`

// vs

const query2 = `{
    take(products, @{10}) {
        name,
        provider {
            name
        }
    }
}`
```

### Change the index
The operations on the return value don't affect the [index](../instance#includes) (which tells you if the information
should be included), so everything is included.

To avoid it, use [index select](./index-select), which keeps the optimization.

```javascript
const query = `{
    products: take(products #{ name }, @{2}) {
        name
    }
}`
```

[on result](./onresult) can make it easier to read:


```javascript
const query = `{
    products #{ name },
    products: take(%{products}, @{2}) {
        name
    }
}`
```

In the previous example it wasn't necessary to remove the extra value, because the result of `take` replaces it. If you
add temporary information that isn't replaced, use [exclude](./exclude) to remove it.

```javascript
const query = `{
    temp: products #{ name },
    take(%{products}, @{2}) {
        name
    },
    !temp // removed after its use
}`
```

:::note
This only makes sense if you use the index of this selection for a conditional operation. For example, `provider` could
mean a join with the table of providers in a relational database.
:::

## Map functions
By default a function receives the whole value, so it runs once and its argument is the array. To run the function for
each item, call it like this:

```javascript
const query = `{
    upperCase(@[products.name])
}`

const input = {
  products: [
    { name: "pencil" },
    { name: "paper" },
  ],
}

const result = {
  products_name: [ 'PENCIL', 'PAPER' ]
}
```

`@[]` around the array means that the function is applied to each item (there can be only one).

:::info
The other arguments must be global values, that is, in the scope of the key of the input, or variables. Even if they are
arrays, they are a single argument.
:::

1. The functions can be composed (the ones for each item and the normal ones):

```javascript
const query = `{
    take(currency(@[ add(@[ids], offset) ]), @quantity)
}`

const input = {
    offset: 100,
    ids: [1, 2, 3, 4, 5],
}

const result = {
  ids_offset_quantity: [ '$101.00', '$102.00', '$103.00' ]
}
```

You can also put the function inside `[]` to say that it's a map function.

```javascript
const query = `{
    [ upperCase(products.name) ]
}`

const input = {
  products: [
    { name: "pencil" },
    { name: "paper" },
  ],
}

const result = {
  products_name: [ 'PENCIL', 'PAPER' ]
}
```

:::info
With the notation `[]` the first argument must be the array.
:::
