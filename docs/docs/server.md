---
sidebar_position: 5
---

# A complete server

An endpoint that validates the query, limits what the role can see, and only looks for the provider if somebody asks for
it:

<Languages>

```go
package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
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
	engine, err := qmap.New(qmap.Config{
		Schemas: `{
			admin { ... },
			client { id, name, price_cents, provider { name } }
		}`,
		Functions: map[string]qmap.Function{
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
		log.Fatal(err)
	}

	http.HandleFunc("QUERY /products/{id}", func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 40_000))
		if err != nil {
			http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
			return
		}

		query, err := engine.Compile(string(body), qmap.WithSchema("client"))
		var queryError *qmap.QueryError
		if errors.As(err, &queryError) {
			w.WriteHeader(http.StatusBadRequest)
			json.NewEncoder(w).Encode(map[string]any{"errors": queryError.Errors})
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

	log.Fatal(http.ListenAndServe(":8080", nil))
}
```

```typescript
import express from "express"
import { createQmap } from "@qmap/engine"

// once
const qmap = createQmap({
  functions: {
    currency: (cents: number | null) => cents === null ? null : `$${(cents / 100).toFixed(2)}`
  },
  schemas: `{
    admin { ... },
    client { id, name, price_cents, provider { name } }
  }`
})

const app = express()

// Express 5, whose types say that some HTTP methods could be missing
app.query!("/products/:id", express.text({ limit: "40kb" }), (req, res) => {
  const { errors, includes, apply } = qmap(req.body, { schema: "client" })

  if (errors) {
    return res.status(400).json({ errors })
  }

  const product = {
    id: 1,
    name: "Pencil",
    price_cents: 250,
    provider: includes(["provider"]) ? { id: 7, name: "ACME" } : null
  }

  res.json(apply(product))
})

app.listen(8080)
```

</Languages>

Try it:

```bash
curl -X QUERY localhost:8080/products/1 -H "Content-Type: text/plain" -d "{ name, price: currency(price_cents) }"
# {"name":"Pencil","price":"$2.50"}
```

- The schema must come from the session of the user, never from the request.
- Without a query, the response has everything that the schema allows.
- An error of the query is for the client, and any other error is a mistake of the server.

## Structs in Go
- `Apply` reads maps, slices and structs. The fields of the structs have their `json` names, and the ones with `json:"-"`
  or without export don't exist for the queries.
- A struct with its own JSON, like `time.Time`, is a value: it doesn't have fields.
- The functions receive the values with their type in Go, and an argument with a selection, like `total(product { price })`,
  is a `*qmap.Object`. The numbers in the query are `float64`, and a missing value is
  `nil`.
