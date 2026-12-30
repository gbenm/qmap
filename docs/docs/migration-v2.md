---
sidebar_position: 8
---

# Migrate to version 2

:::caution
Version 2 has security fixes. Update if you receive queries from the clients.
:::

## Syntax
There is one way to write each thing:

| Version 1 | Version 2 |
|---|---|
| `upperCase(@[tags])`, `[upperCase(tags)]` | `upperCase(tags[])` |
| `take(items, @{10})` | `take(items, 10)`, the previous one still works |
| `filter(items, @{true})` | `filter(items, true)`, the previous one still works |
| `fn!(x)` | `fn(x)` |

The errors show the new syntax. The strings still need `@{"text"}`, because `"text"` is a field.

If a client can't change at the same time as the server, keep both versions with an alias of npm and choose one with a
header or another path:

```bash
npm install @qmap/engine@2 qmap-v1@npm:@qmap/engine@1
```

## API

| Version 1 | Version 2 |
|---|---|
| `qmapCreator()` | `createQmap()`, the previous name still works |
| `apply(data, { schema, variables })` | `qmap(query, { schema, variables })` |
| `includes(path, { schema })` | `qmap(query, { schema })` |
| `mode: "compiler"` | `mode: "always-compile"` |
| `ignoreIndex` | removed |

`apply` and `includes` always use the same schema now. Before, it was easy to change it in only one of them. If `apply`
receives a `schema` or `variables` it throws an error.

## Mistakes are errors
Before, some mistakes returned more data than expected.

- **Unknown schema:** throws an error. Before, nothing was filtered.
- **Invalid `schemas` or `queries`:** `createQmap` throws an error.
- **Invalid query:** `apply` throws an error and `includes` returns `false`. Before, a part of the query was applied.
  Check `errors` before `apply`.
- **Unknown function or predefined query:** they are in `errors`.
- **Text after the query:** `{ id } { name }` is an error.
- **`errors`:** it's a list of strings, with the line and the column.
- **[Limits](./create-instance#limits):** the very big queries are rejected.
- **`tags[]`:** the argument must be a list. If it's `null`, the result is `null`.

## `includes` is exact
- It understands the renamed fields of the schemas and the predefined queries.
- It's `true` in some cases where it was `false` by mistake, e.g. `includes(["provider", "city"])` with
  `{ provider { name }, ... }`.
- It's `false` if a later field replaces the value, e.g. `includes(["provider"])` with `{ ..., provider: id }`.
- The functions of a schema don't run if the query doesn't use their result.

## Other changes
- `mode` only affects the call that has it.
- `!"my field"` removes the field.
- `take(items, 2) { ...common }` applies the spread.
- Only the objects have fields: `name.length` is `null`.
- A missing variable is `null`.
- `__proto__` is a reserved name, and `constructor` is only read if it's a field of the object.
- The cache doesn't save the invalid queries.

## Improvements
- No dependencies, and the package is about 6 times smaller.
- The queries compile about 3 times faster.
- The same language in [Go](./intro#go-or-typescript), and a [client](./client) for TypeScript.
