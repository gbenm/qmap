---
sidebar_position: 4
---

# Cache

A query compiles in microseconds, so most APIs don't need a cache. It's useful to avoid sending the same query many times
(see [persisted queries](#persisted-queries)).

qmap doesn't include an implementation, you decide where to save the compiled queries:

<Languages>

```go
type Cache struct {
	mutex   sync.Mutex
	queries map[string]*qmap.CompiledQuery
}

func (cache *Cache) Get(query string) (*qmap.CompiledQuery, bool) {
	cache.mutex.Lock()
	defer cache.mutex.Unlock()
	compiled, found := cache.queries[query]
	return compiled, found
}

func (cache *Cache) Set(query string, compiled *qmap.CompiledQuery) {
	cache.mutex.Lock()
	defer cache.mutex.Unlock()
	if len(cache.queries) >= 1_000 {
		clear(cache.queries)
	}
	cache.queries[query] = compiled
}

func newEngine() (*qmap.Engine, error) {
	return qmap.New(qmap.Config{
		Cache: &Cache{queries: map[string]*qmap.CompiledQuery{}},
	})
}
```

```typescript
import { createQmap, chain } from "@qmap/engine"
import { InMemoryCache, FifoCache, HashCache } from "./my-cache"

const qmap = createQmap({
  cache: new InMemoryCache().accept(chain(new HashCache(), new FifoCache(100)))
})

// The query goes to HashCache, which gives its hash to FifoCache, which keeps
// only the last 100. InMemoryCache saves the compiled query
```

</Languages>

:::caution
The clients write the queries, so always limit the size of the cache.
:::

In Go the cache must be safe for concurrent use. The invalid queries aren't saved.

## Persisted queries
The client sends the query once and then uses its hash:

<Languages>

```go
var persisted sync.Map // use a database or limit its size

func saveQuery(query string) string {
	sum := sha256.Sum256([]byte(query))
	hash := hex.EncodeToString(sum[:])
	persisted.Store(hash, query)
	return hash
}

func compileHash(engine *qmap.Engine, hash string) (*qmap.Query, error) {
	query, found := persisted.Load(hash)
	if !found {
		return nil, errors.New("unknown hash")
	}
	return engine.Compile(query.(string))
}
```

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

</Languages>

## Classes of TypeScript
`CacheStore` saves the values, and `CachePolicy` manages the keys, so they can be combined.

### CacheStore
Extend `CacheStore`, and leave the rest of the behavior to the policies:

```typescript
import { CacheStore } from "@qmap/engine"

export default class InMemoryCache extends CacheStore<string> {
  //...
}
```

- Example: [InMemoryCache](https://github.com/gbenm/qmap/blob/main/packages/engine/src/cache/__testing__/InMemoryCache.ts)
- `_hasKey` shouldn't throw errors.
- `accept(policy)` adds the policies.

### CachePolicy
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
- `chain(a, b, c)` calls them in that order, and then the store. It's the same as `a.pipe(b.pipe(c))`.
