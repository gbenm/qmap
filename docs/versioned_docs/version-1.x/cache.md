---
sidebar_position: 4
---

# Compiler Cache

## Usage
### Simple
The simple way to use a cache is an instance of `CacheStore`. It must work with `string` as its internal and external
key, otherwise it needs a `CachePolicy`.

```javascript
import { qmapCreator } from "@qmap/engine"
import { InMemoryCache } from "mycachelib" // fictional package

const qmap = qmapCreator({
    cache: new InMemoryCache()
})
```

See [what is CacheStore?](#cachestore)

### With `CachePolicy`
- See [what is CacheStore?](#cachestore)
- See [what is CachePolicy?](#cachepolicy)

```javascript
import { qmapCreator } from "@qmap/engine"
import { InMemoryCache, FifoCache, HashCache } from "mycachelib" // fictional package

const cache = new InMemoryCache()
    .accept(new HashCache().pipe(new FifoCache(100)))

const qmap = qmapCreator({
    cache
})
```

Here the main policy is `HashCache`, which receives the query as it is. Then the **hash of the query** goes to
`FifoCache`, which keeps only **100** queries and replaces them in `FIFO` order. At the end the value goes to
`InMemoryCache`, the `CacheStore`, which keeps the queries in memory.

- Implementation of [HashCache](https://github.com/gbenm/qmap/blob/v1.1.3/src/cache/__testing__/HashCache.ts)
- Implementation of [FifoCache](https://github.com/gbenm/qmap/blob/v1.1.3/src/cache/__testing__/FIFOCache.ts)
- Implementation of [InMemoryCache](https://github.com/gbenm/qmap/blob/v1.1.3/src/cache/__testing__/InMemoryCache.ts)

### HashCache example
- See [HashCache](https://github.com/gbenm/qmap/blob/v1.1.3/src/cache/__testing__/HashCache.ts)

For example, to avoid sending the queries in the **query string**, or to make them smaller, you can do something like
this (the example simulates an API).

```typescript
// fictional packages
import { qmap } from "mypackage"
import { HashCache } from "mycachelib"
import { getProducts } from "myusecaselib"

function getHashCache() {
    const cache = qmap.cache

    if (!cache) {
        throw new Error("No cache!")
    }

    return cache.getMainPolicy<HashCache>()
}

app.get("/query/:hash", (req, res) => {
    const hashCache = getHashCache()

    res.json({
        incache: hashCache.hasKey(req.params.hash)
    })
}) // ask if the hash is registered

app.post("/query", (req, res) => {
    const hashCache = getHashCache()

    const query = req.body.query
    const hash = hashCache.computeAndSave(query, { query })

    res.json({
        hash
    })
}) // register the query

app.get("/products", (req, res) => {
    const hash = req.query.hash

    // throws an error if the hash isn't in the cache
    const { apply } = qmap(hash, { mode: "only-cache" })

    const products = getProducts()

    res.json(apply(
        { status: "success", data: { products } },
        { over: ["data"] }
    ))
})
```

## CacheStore
### What is it?
It saves the information. Avoid adding specific behaviors to it, because that is the job of `CachePolicy`.

- For example, [InMemoryCache](https://github.com/gbenm/qmap/blob/v1.1.3/src/cache/__testing__/InMemoryCache.ts) only keeps the values in memory.

### Create one
Extend `CacheStore`:

```typescript
import { CacheStore } from "@qmap/engine"

export default class InMemoryCache extends CacheStore<string> {
    //...
}
```

- The method `_hasKey` shouldn't throw errors.

### Add a `CachePolicy`
Use `accept` to add policies to the store:
```javascript
const cache = new InMemoryCache().accept(policy)
```

## CachePolicy
### What is it?
It manages or transforms the keys. It **shouldn't** save the values, its `cache` does that. Examples:

- [HashCache](https://github.com/gbenm/qmap/blob/v1.1.3/src/cache/__testing__/HashCache.ts)
- [FifoCache](https://github.com/gbenm/qmap/blob/v1.1.3/src/cache/__testing__/FIFOCache.ts)

### Create one
Extend `CachePolicy`:

```typescript
import { CachePolicy } from "@qmap/engine"

export default class MyCachePolicy extends CachePolicy<string, number> {
    //...
}
```

- The method `hasKey` shouldn't throw errors.

- `save` receives an external key and transforms it to an internal key. In the previous example it must convert a `string` to the `number` that the cache uses inside.

    ```typescript
    import { CachePolicy } from "@qmap/engine"

    export default class MyCachePolicy extends CachePolicy<string, number> {
        private keyMap: { [k: number]: unknown } = {}

        save(key: string, data: unknown): number {
            const innerKey = key.length
            const nextCacheKey = this.cache.save(innerKey, data)
            this.keyMap[innerKey] = nextCacheKey
            return innerKey
        }
    }
    ```

    It isn't necessary to transform the key. You can have a `CachePolicy<T, T>` that returns the same key of type `T`.
    For example, a FIFO or LRU policy only manages the space.

- `update`, `remove`, `hasKey` and `lookup` use the internal key, here a `number`.

### Chain policies
Use the method `pipe`. It returns the same instance, so calling `pipe` many times only replaces the next policy of the
chain.

#### Chain 2 instances
```javascript
const hashCachePolicy = new HashCache().pipe(new FifoCache(100))
```

#### Chain more than 2 instances
```javascript
const hashCachePolicy = hashCache.pipe(fifo.pipe(other))
```
The order of the calls is `hashCache -> fifo -> other -> store`.

### Use `chain`
Use `chain` to avoid calling `pipe`:

```javascript
import { chain } from "@qmap/engine"

const hashCache = chain(new HashCache(), new FifoCache(100), new OtherPolicy())
```

The order of the calls is `Hash -> Fifo -> OtherPolicy -> CacheStore`.
