---
sidebar_position: 4
---

# Cache

A query compiles in microseconds, so most APIs don't need a cache. It's useful to avoid sending the same query many times
(see [persisted queries](#persisted-queries)).

The engine doesn't include an implementation, only the classes to create one. In [Go](./go) it's an interface with `Get`
and `Set`.

```javascript
import { qmapCreator, chain } from "@qmap/engine"
import { InMemoryCache, FifoCache, HashCache } from "./my-cache"

const qmap = qmapCreator({
    cache: new InMemoryCache().accept(chain(new HashCache(), new FifoCache(100)))
})
```

The query goes to `HashCache`, which gives its hash to `FifoCache`, which keeps only the last 100. `InMemoryCache` saves
the compiled query.

:::caution
The clients write the queries, so always limit the size of the cache.
:::

## CacheStore
Saves the values. Extend `CacheStore`, and leave the rest of the behavior to the policies:

```typescript
import { CacheStore } from "@qmap/engine"

export default class InMemoryCache extends CacheStore<string> {
    //...
}
```

- Example: [InMemoryCache](https://github.com/gbenm/qmap/blob/main/packages/engine/src/cache/__testing__/InMemoryCache.ts)
- `_hasKey` shouldn't throw errors.
- `accept(policy)` adds the policies.

## CachePolicy
Manages the keys, or changes them, but doesn't save the values. Extend `CachePolicy<ExternalKey, InternalKey>`:

```typescript
import { CachePolicy } from "@qmap/engine"

export default class MyCachePolicy extends CachePolicy<string, number> {
    private keyMap: { [k: number]: unknown } = {}

    save(key: string, data: unknown): number {
        const innerKey = key.length
        this.keyMap[innerKey] = this.cache.save(innerKey, data)
        return innerKey
    }

    //...
}
```

- Examples: [HashCache](https://github.com/gbenm/qmap/blob/main/packages/engine/src/cache/__testing__/HashCache.ts) and [FifoCache](https://github.com/gbenm/qmap/blob/main/packages/engine/src/cache/__testing__/FIFOCache.ts)
- `save` receives the external key and returns the internal one. `update`, `remove`, `hasKey` and `lookup` receive the
  internal one.
- A policy that only manages the space, like FIFO or LRU, uses the same key: `CachePolicy<T, T>`.
- `hasKey` shouldn't throw errors.

### Join policies
`chain(a, b, c)` calls them in that order, and then the store. It's the same as `a.pipe(b.pipe(c))`. Calling `pipe` twice
on the same policy replaces the next one.

## Persisted queries
The client sends the query once and then uses its hash:

```typescript
const hashCache = qmap.cache.getMainPolicy<HashCache>()

app.post("/queries", (req, res) => {
    const { query } = req.body
    res.json({ hash: hashCache.computeAndSave(query, { query }) })
})

app.get("/products", (req, res) => {
    // throws an error if the hash isn't in the cache
    const { apply } = qmap(req.query.hash, { mode: "only-cache" })

    res.json(apply(getProducts()))
})
```
