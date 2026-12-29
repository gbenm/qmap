---
sidebar_position: 5
---

# Go

```bash
go get github.com/gbenm/qmap/go
```

It's the same language with the same results: both engines run the same tests. Only the API changes.

```go
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"

	qmap "github.com/gbenm/qmap/go"
)

type Provider struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

type Product struct {
	ID         int       `json:"id"`
	Name       string    `json:"name"`
	PriceCents int       `json:"price_cents"`
	Provider   *Provider `json:"provider"`
}

func main() {
	// once, it's safe for concurrent use
	q, err := qmap.New(qmap.Config{
		Schemas: `{
			admin { ... },
			client { id, name, price_cents, provider { name } }
		}`,
		Functions: map[string]qmap.Func{
			"currency": func(args ...any) (any, error) {
				cents, ok := args[0].(int)
				if !ok {
					return nil, nil
				}
				return fmt.Sprintf("$%.2f", float64(cents)/100), nil
			},
		},
	})
	if err != nil {
		panic(err)
	}

	http.HandleFunc("QUERY /products/{id}", func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 40_000))
		if err != nil {
			http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
			return
		}

		query, err := q.Compile(string(body), qmap.WithSchema("client"))
		var queryError *qmap.QueryError
		if errors.As(err, &queryError) {
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(map[string]any{"errors": []string{queryError.Message}})
			return
		}
		if err != nil {
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}

		product := Product{ID: 1, Name: "Pencil", PriceCents: 250}
		if query.Includes("provider") {
			product.Provider = &Provider{ID: 7, Name: "ACME"}
		}

		result, err := query.Apply(product)
		if err != nil {
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		json.NewEncoder(w).Encode(result)
	})

	http.ListenAndServe(":8080", nil)
}
```

## Data
- `Apply` reads maps, slices and structs. The fields of the structs have their `json` names, and the ones with `json:"-"`
  or without export don't exist for the queries.
- A struct with its own JSON, like `time.Time`, is a value: it doesn't have fields.
- The functions receive the values with their type in Go. The numbers in the query are `float64`, and a missing value is
  `nil`.

## Differences with Node.js

| Node.js | Go |
|---|---|
| `qmapCreator(options)` | `qmap.New(qmap.Config{})` |
| `qmap(query, { schema, variables })` | `q.Compile(query, qmap.WithSchema(s), qmap.WithVariables(v))` |
| `errors` | `*qmap.QueryError`, for a response 400 |
| unknown schema: throws an error | `qmap.ErrSchemaNotFound` |
| `includes(["provider", "name"])` | `query.Includes("provider", "name")` |
| `apply(data)` | `query.Apply(data)` |
| `apply(data, { over: ["data"] })` | `query.ApplyOver(data, "data")` |
| `maxNodes: Infinity` | `MaxNodes: -1` |
| `CacheStore` | `qmap.Cache`, an interface with `Get` and `Set` |
| `mode: "only-cache"` | `qmap.OnlyCache`, returns `qmap.ErrCacheMiss` |
