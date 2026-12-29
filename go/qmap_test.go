package qmap

import (
	"encoding/json"
	"errors"
	"sync"
	"testing"
	"time"
)

type base struct {
	ID        int       `json:"id"`
	CreatedAt time.Time `json:"created_at"`
}

type provider struct {
	base
	Name   string `json:"name"`
	Secret string `json:"-"`
}

type product struct {
	base
	Name     string            `json:"name"`
	Price    float64           `json:"price,omitempty"`
	Provider *provider         `json:"provider"`
	Related  []product         `json:"related"`
	Labels   map[string]string `json:"labels"`
	Untagged string
	private  string
}

func sample() product {
	date := time.Date(2026, 1, 2, 0, 0, 0, 0, time.UTC)
	return product{
		base: base{1, date}, Name: "pencil", Untagged: "u", private: "p",
		Provider: &provider{base{7, date}, "ACME", "secret"},
		Related:  []product{{base: base{2, date}, Name: "paper"}},
		Labels:   map[string]string{"color": "red"},
	}
}

func mustNew(t testing.TB, config Config) *Engine {
	t.Helper()
	engine, err := New(config)
	if err != nil {
		t.Fatal(err)
	}
	return engine
}

func applyJSON(t testing.TB, engine *Engine, query string, target any, options ...Option) string {
	t.Helper()
	compiled, err := engine.Compile(query, options...)
	if err != nil {
		t.Fatal(err)
	}
	result, err := compiled.Apply(target)
	if err != nil {
		t.Fatal(err)
	}
	data, err := json.Marshal(result)
	if err != nil {
		t.Fatal(err)
	}
	return string(data)
}

func TestStructs(t *testing.T) {
	engine := mustNew(t, Config{})

	for query, expected := range map[string]string{
		"{ id, name, price }":                           `{"id":1,"name":"pencil","price":0}`,
		"{ provider { id, name, Secret, \"-\" } }":      `{"provider":{"-":null,"Secret":null,"id":7,"name":"ACME"}}`,
		"{ related { name, provider { name } } }":       `{"related":[{"name":"paper","provider":null}]}`,
		"{ related.name, related.provider.name }":       `{"related_name":["paper"],"related_provider_name":[null]}`,
		"{ labels { color, size }, Untagged, private }": `{"Untagged":"u","labels":{"color":"red","size":null},"private":null}`,
		"{ created_at, x: created_at { wall } }":        `{"created_at":"2026-01-02T00:00:00Z","x":{"wall":null}}`,
		"{ provider { ..., !created_at } }":             `{"provider":{"id":7,"name":"ACME"}}`,
		"{ ..., !created_at, !provider, !related }":     `{"Untagged":"u","id":1,"labels":{"color":"red"},"name":"pencil"}`,
	} {
		target := sample()
		for _, target := range []any{target, &target} {
			if result := applyJSON(t, engine, query, target); result != expected {
				t.Errorf("%s\nexpected %s\nreceived %s", query, expected, result)
			}
		}
	}

	if result := applyJSON(t, engine, "{ id }", []product{sample()}); result != `[{"id":1}]` {
		t.Error(result)
	}
	if result := applyJSON(t, engine, "{ id }", (*product)(nil)); result != "null" {
		t.Error(result)
	}
}

func TestErrorTypes(t *testing.T) {
	engine := mustNew(t, Config{Schemas: "{ user { id } }", Functions: map[string]Function{
		"fail": func(...any) (any, error) { return nil, errors.New("boom") },
	}})

	var queryError *QueryError
	if _, err := engine.Compile("{ id"); !errors.As(err, &queryError) {
		t.Errorf("expected a QueryError, received %v", err)
	}
	if _, err := engine.Compile("{ one(id), two(id) }"); !errors.As(err, &queryError) || len(queryError.Errors) != 2 {
		t.Errorf("expected an error for each function, received %v", err)
	}
	if _, err := engine.Compile("{ id }", WithSchema("admin")); !errors.Is(err, ErrSchemaNotFound) || errors.As(err, &queryError) {
		t.Errorf("expected ErrSchemaNotFound, received %v", err)
	}

	compiled, err := engine.Compile("{ fail(id) }")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := compiled.Apply(sample()); err == nil || err.Error() != "function fail: boom" {
		t.Errorf("received %v", err)
	}
}

func TestExtends(t *testing.T) {
	upper := specFunctions["upperCase"]
	parent := mustNew(t, Config{
		Functions: map[string]Function{"upperCase": upper}, Schemas: "{ user { id, name } }",
		Queries: "{ short { name } }", DefaultSchema: "user", Limits: Limits{MaxNodes: 2},
	})
	child := mustNew(t, Config{Extends: parent, Schemas: "{ admin { ... } }"})

	if result := applyJSON(t, child, "short { upperCase(name) }", sample(), WithSchema("user")); result != `{"name":"PENCIL"}` {
		t.Error(result)
	}
	if _, err := child.Compile("{ a, b, c }"); err == nil {
		t.Error("the limits must be inherited")
	}
	if result := applyJSON(t, parent, "{ price }", sample()); result != `{"price":null}` {
		t.Error(result)
	}
}

type mapCache struct {
	sync.Map
	hits int
}

func (c *mapCache) Get(query string) (*CompiledQuery, bool) {
	value, found := c.Load(query)
	if !found {
		return nil, false
	}
	c.hits++
	return value.(*CompiledQuery), true
}

func (c *mapCache) Set(query string, compiled *CompiledQuery) { c.Store(query, compiled) }

func TestCache(t *testing.T) {
	cache := &mapCache{}
	engine := mustNew(t, Config{Cache: cache})

	if _, err := engine.Compile("{ id }", WithMode(ModeOnlyCache)); !errors.Is(err, ErrCacheMiss) {
		t.Errorf("expected ErrCacheMiss, received %v", err)
	}
	for range 3 {
		if result := applyJSON(t, engine, "{ id }", sample()); result != `{"id":1}` {
			t.Error(result)
		}
	}
	if cache.hits != 2 {
		t.Errorf("expected 2 hits, received %d", cache.hits)
	}
	applyJSON(t, engine, "{ id }", sample(), WithMode(ModeAlwaysCompile))
	if cache.hits != 2 {
		t.Error("ModeAlwaysCompile must not read the cache")
	}
	engine.Compile("{ id")
	if _, found := cache.Get("{ id"); found {
		t.Error("the invalid queries must not be cached")
	}
}

func TestApplyOver(t *testing.T) {
	compiled, err := mustNew(t, Config{}).Compile("{ id }")
	if err != nil {
		t.Fatal(err)
	}
	result, err := compiled.ApplyOver(map[string]any{"status": "ok", "body": map[string]any{"data": sample()}}, "body", "data")
	if err != nil {
		t.Fatal(err)
	}
	if data, _ := json.Marshal(result); string(data) != `{"body":{"data":{"id":1}},"status":"ok"}` {
		t.Error(string(data))
	}
	if _, err := compiled.ApplyOver(map[string]any{}, "nope", "data"); err == nil {
		t.Error("expected an error")
	}
}

func TestConcurrentUse(t *testing.T) {
	compiled, err := mustNew(t, Config{}).Compile("{ name, provider { &.name }, x: %{name} }")
	if err != nil {
		t.Fatal(err)
	}
	var wait sync.WaitGroup
	for range 50 {
		wait.Add(1)
		go func() {
			defer wait.Done()
			if _, err := compiled.Apply(sample()); err != nil || !compiled.Includes("provider") {
				t.Error("unexpected result", err)
			}
		}()
	}
	wait.Wait()
}
