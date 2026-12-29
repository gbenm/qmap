package qmap

import (
	"encoding/json"
	"fmt"
	"testing"
)

// The same work as spec/bench.cjs, which runs both and compares them

const benchQuery = "{ id, name, price: currency(price_cents), provider { name }, tags: upperCase(tags[]) }"

type benchProvider struct {
	ID    int    `json:"id"`
	Name  string `json:"name"`
	Phone string `json:"phone"`
}

type benchProduct struct {
	ID         int            `json:"id"`
	Name       string         `json:"name"`
	PriceCents int            `json:"price_cents"`
	CostCents  int            `json:"cost_cents"`
	Tags       []string       `json:"tags"`
	Provider   *benchProvider `json:"provider"`
}

func benchData(count int) []benchProduct {
	products := make([]benchProduct, count)
	for i := range products {
		products[i] = benchProduct{i, "Pencil", 250, 90, []string{"a", "b"}, &benchProvider{7, "ACME", "555-0101"}}
	}
	return products
}

func BenchmarkQMap(b *testing.B) {
	engine := mustNew(b, Config{
		Functions: map[string]Function{
			"currency": func(args ...any) (any, error) {
				return fmt.Sprintf("$%.2f", float64(args[0].(int))/100), nil
			},
			"upperCase": specFunctions["upperCase"],
		},
		Schemas: "{ client { id, name, price_cents, tags, provider { id, name } } }",
	})
	compile := func() *Query {
		query, err := engine.Compile(benchQuery, WithSchema("client"))
		if err != nil {
			b.Fatal(err)
		}
		return query
	}
	apply := func(query *Query, target any) {
		if _, err := query.Apply(target); err != nil {
			b.Error(err)
		}
	}
	query, one, list := compile(), benchData(1)[0], benchData(1_000)
	request := func() {
		query := compile()
		query.Includes("provider")
		apply(query, one)
	}

	b.Run("compile", func(b *testing.B) {
		for range b.N {
			compile()
		}
	})
	b.Run("includes", func(b *testing.B) {
		for range b.N {
			query.Includes("provider", "name")
		}
	})
	b.Run("object", func(b *testing.B) {
		for range b.N {
			apply(query, one)
		}
	})
	b.Run("list", func(b *testing.B) {
		for range b.N {
			apply(query, list)
		}
	})
	b.Run("json", func(b *testing.B) {
		for range b.N {
			result, err := query.Apply(list)
			if err != nil {
				b.Fatal(err)
			}
			if _, err := json.Marshal(result); err != nil {
				b.Fatal(err)
			}
		}
	})
	b.Run("request", func(b *testing.B) {
		for range b.N {
			request()
		}
	})
	b.Run("parallel", func(b *testing.B) {
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				request()
			}
		})
	})
}
