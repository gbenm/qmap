package qmap

import (
	"encoding/json"
	"errors"
	"fmt"
	"slices"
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
		"{ provider { id, name, Secret, \"-\" } }":      `{"provider":{"id":7,"name":"ACME","Secret":null,"-":null}}`,
		"{ related { name, provider { name } } }":       `{"related":[{"name":"paper","provider":null}]}`,
		"{ related.name, related.provider.name }":       `{"related_name":["paper"],"related_provider_name":[null]}`,
		"{ labels { color, size }, Untagged, private }": `{"labels":{"color":"red","size":null},"Untagged":"u","private":null}`,
		"{ created_at, x: created_at { wall } }":        `{"created_at":"2026-01-02T00:00:00Z","x":{"wall":null}}`,
		"{ provider { ..., !created_at } }":             `{"provider":{"id":7,"name":"ACME"}}`,
		"{ ..., !created_at, !provider, !related }":     `{"id":1,"name":"pencil","labels":{"color":"red"},"Untagged":"u"}`,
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

func TestObject(t *testing.T) {
	engine := mustNew(t, Config{Functions: map[string]Function{"list": specFunctions["list"]}})

	// the order is the one of the query, like in JavaScript
	for query, expected := range map[string]string{
		"{ price, name, id }":                                  `{"price":0,"name":"pencil","id":1}`,
		"{ name, id, name: Untagged }":                         `{"name":"u","id":1}`,
		"{ ..., !created_at, !provider, !related, z: name }":   `{"id":1,"name":"pencil","labels":{"color":"red"},"Untagged":"u","z":"pencil"}`,
		"{ id, name, !id, id }":                                `{"name":"pencil","id":1}`,
		"{ x: { b: id, a: list(id, provider { name, id }) } }": `{"x":{"b":1,"a":[1,{"name":"ACME","id":7}]}}`,
	} {
		if result := applyJSON(t, engine, query, sample()); result != expected {
			t.Errorf("%s\nexpected %s\nreceived %s", query, expected, result)
		}
	}

	query, err := engine.Compile("{ name, provider { id }, \"<\": id }")
	if err != nil {
		t.Fatal(err)
	}
	result, err := query.Apply(sample())
	if err != nil {
		t.Fatal(err)
	}
	object := result.(*Object)
	if object.Get("name") != "pencil" || object.Get("provider").(*Object).Get("id") != 7 || object.Get("nope") != nil {
		t.Error("unexpected values")
	}
	var names []string
	for name := range object.All() {
		names = append(names, name)
	}
	if !slices.Equal(names, []string{"name", "provider", "<"}) {
		t.Error(names)
	}
}

func TestObjectWithManyFields(t *testing.T) {
	target := map[string]any{}
	query := "{ ..."
	for i := range 100 {
		target[fmt.Sprintf("f%02d", i)] = i
	}
	for i := range 50 {
		query += fmt.Sprintf(", !f%02d, f%02d: f%02d", i*2, i*2+1, i)
	}

	compiled, err := mustNew(t, Config{}).Compile(query + " }")
	if err != nil {
		t.Fatal(err)
	}
	result, err := compiled.Apply(target)
	if err != nil {
		t.Fatal(err)
	}
	count := 0
	for name, value := range result.(*Object).All() {
		if name != fmt.Sprintf("f%02d", count*2+1) || value != count {
			t.Errorf("%s = %v", name, value)
		}
		count++
	}
	if count != 50 {
		t.Errorf("expected 50 fields, received %d", count)
	}
}

func TestObjectJSON(t *testing.T) {
	// the same text as encoding/json, except for the order
	for _, value := range []any{
		nil, true, 1, -7, 2.5, 1e30, "a", "\"<é😀>\\\n&\u2028\x01", "\xff", []string{"<"}, []any(nil), []any{}, []any{1, "é", nil},
		time.Date(2026, 1, 2, 0, 0, 0, 0, time.UTC), map[string]any{"b": 1, "a": "<"}, json.Number("1.50"), int64(9),
	} {
		expected, err := json.Marshal(map[string]any{"é\"": value})
		if err != nil {
			t.Fatal(err)
		}
		object := &Object{}
		object.set("é\"", value)
		if data, err := json.Marshal(object); err != nil || string(data) != string(expected) {
			t.Errorf("expected %s, received %s %v", expected, data, err)
		}
	}

	object := &Object{}
	object.set("x", func() {})
	if _, err := json.Marshal([]any{object}); err == nil {
		t.Error("expected an error")
	}
}
