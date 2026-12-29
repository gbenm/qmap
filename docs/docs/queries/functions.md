---
sidebar_position: 4
---

# Functions
A query can call the functions that the server [declares](../create-instance#functions):

```qmap
{
  name,
  price: currency(price_cents)
}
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

The server gives the variables their value, of any type. A missing one is `null`:

<Languages>

```go
query, err := engine.Compile("{ take(items, @count) }", qmap.WithVariables(map[string]any{"count": 5}))
```

```typescript
qmap("{ take(items, @count) }", { variables: { count: 5 } })
```

</Languages>

## Each item of a list
A function receives the complete list. Add `[]` to call it with each item:

```json title="Input"
{
  "products": [
    { "name": "pencil" },
    { "name": "paper" }
  ]
}
```

```qmap
{
  upperCase(products.name[])
}
```

```json title="Result"
{ "products_name": ["PENCIL", "PAPER"] }
```

- Only one argument can have `[]`, the others are the same in each call.
- If the value is `null` the result is `null`, and if it isn't a list it's an error.

The functions can be mixed:

```qmap
{
  prices: take(currency(add(prices, tax)[]), 3)
}
```

## Selection of the result
```qmap
{
  take(products, 10) { name }
}
```

It's faster than `take(products { name }, 10)`, which selects the name of all the products and then takes 10.

## Fields of the argument
qmap doesn't know which fields a function uses, so [includes](../instance#includes) says that it needs the complete
argument. Use [`#{}`](./index-select) to say which ones are necessary:

```qmap
{
  products: take(products #{ name }, 2) { name }
}
```

Now only `name` is needed, so a join with the provider of the products can be omitted.

## Write a function

<Languages>

```go
var take qmap.Function = func(args ...any) (any, error) {
	products, _ := args[0].([]Product)
	count, ok := args[1].(float64)
	if !ok || count < 0 {
		return nil, errors.New("the count must be a positive number")
	}
	return products[:min(len(products), int(count))], nil
}
```

```typescript
const take = (list: unknown[] | null, count: unknown) => {
  if (typeof count !== "number" || count < 0) {
    throw new Error("the count must be a positive number")
  }
  return list?.slice(0, count)
}
```

</Languages>

- They receive data that the client chooses, so validate the arguments. The client can also omit them.
- The values can be missing: `null` in TypeScript and `nil` in Go.
- In Go, a field has its original type and a number of the query is a `float64`.
- An error in a function is an error of `apply`.
- They are synchronous.
