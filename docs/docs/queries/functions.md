---
sidebar_position: 4
---

# Functions
A query can call the functions that the server [declares](../create-instance#functions):

```javascript
const qmap = qmapCreator({
    functions: {
        currency: (cents) => `$${(cents / 100).toFixed(2)}`,
        take: (list, count) => list.slice(0, count),
        upperCase: (text) => text.toUpperCase()
    }
})

const query = `{
    name,
    price: currency(price_cents)
}`
```

- Without a new name, the result joins the names of the arguments: `currency(price_cents)` is `price_cents`.
- The arguments come from the input, not from the result. Use [on result](./onresult) for the latter.
- An unknown function is an error of the query.

## Arguments
| Argument | Example |
|---|---|
| field | `upperCase(name)` |
| inner field | `upperCase(provider.name)` |
| field with a selection | `total(products { price })` |
| another function | `upperCase(concat(first_name, last_name))` |
| number or boolean | `take(items, 10)`, `sort(items, true)` |
| string | `sort(items, @{"name"})` |
| variable | `take(items, @count)` |
| each item of a list | `upperCase(tags[])` |

:::caution
`"name"` is a field. A string is `@{"name"}`.
:::

The variables are in the options, and they can have any type. A missing one is `null`:

```javascript
qmap("{ take(items, @count) }", { variables: { count: 5 } })
```

## Each item of a list
A function receives the complete list. Add `[]` to call it with each item:

```javascript
const query = `{
    upperCase(products.name[])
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

- Only one argument can have `[]`, the others are the same in each call.
- If the value is `null` the result is `null`, and if it isn't a list it's an error.

The functions can be mixed:

```javascript
const query = `{
    prices: take(currency(add(prices, tax)[]), 3)
}`
```

## Selection of the result
```javascript
const query = `{
    take(products, 10) { name }
}`
```

It's faster than `take(products { name }, 10)`, which selects the name of all the products and then takes 10.

## Fields of the argument
qmap doesn't know which fields a function uses, so [`includes`](../instance#includes) says that it needs the complete
argument. Use [`#{}`](./index-select) to say which ones are necessary:

```javascript
const query = `{
    products: take(products #{ name }, 2) { name }
}`

includes(["products", "name"]) // true
includes(["products", "provider"]) // false, the join isn't needed
```

## Write a function
- The arguments can be `null`.
- An error in a function is an error of `apply`.
- They are synchronous.
- They receive data that the client chooses, so validate the arguments if the function is expensive.
