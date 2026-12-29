// Package qmap lets the clients of an API choose the fields of the response,
// while the server limits what they can see.
//
//	q, err := qmap.New(qmap.Config{
//		Schemas: `{ admin { ... }, client { id, name, provider { name } } }`,
//	})
//	query, err := q.Compile(`{ name, provider { name } }`, qmap.WithSchema("client"))
//	if query.Includes("provider") {
//		// the join is needed
//	}
//	result, err := query.Apply(product)
//
// The language is the same of @qmap/engine, see https://gbenm.github.io/qmap/
package qmap

import (
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"
	"sync"
)

var (
	// ErrSchemaNotFound is a mistake of the server, the data isn't returned without a filter
	ErrSchemaNotFound = errors.New("not found")
	ErrCacheMiss      = errors.New("the query is not in the cache")
)

// QueryError is a mistake in the query of the client, e.g. for a 400 response
type QueryError struct{ Message string }

func (e *QueryError) Error() string { return e.Message }

type schemaError struct{ name string }

func (e *schemaError) Error() string        { return fmt.Sprintf(`Schema "%s" not found`, e.name) }
func (e *schemaError) Is(target error) bool { return target == ErrSchemaNotFound }

// Func is a function that the queries can call. The missing values are nil and the numbers of the
// query are float64, the other arguments have the type of the input
type Func func(args ...any) (any, error)

// Limits of the queries of the clients. Zero uses the value of Extends or the default, and a
// negative number removes the limit
type Limits struct {
	// MaxLength is the number of characters, 10 000 by default
	MaxLength int
	// MaxDepth is the number of nested levels after expanding the spreads, 20 by default
	MaxDepth int
	// MaxNodes is the number of nodes after expanding the spreads, 1 000 by default
	MaxNodes int
	// MaxOperations is the number of fields that Apply can process, 5 000 000 by default
	MaxOperations int
}

var (
	defaultLimits = Limits{10_000, 20, 1_000, 5_000_000}
	noLimits      = Limits{-1, -1, -1, -1}
)

func (l Limits) or(other Limits) Limits {
	pick := func(a, b int) int {
		if a != 0 {
			return a
		}
		return b
	}
	return Limits{
		pick(l.MaxLength, other.MaxLength), pick(l.MaxDepth, other.MaxDepth),
		pick(l.MaxNodes, other.MaxNodes), pick(l.MaxOperations, other.MaxOperations),
	}
}

func exceeds(value, limit int) bool { return limit >= 0 && value > limit }

// Cache of compiled queries. It must be safe for concurrent use and should have a maximum size,
// because the clients write the queries
type Cache interface {
	Get(query string) (*Compiled, bool)
	Set(query string, compiled *Compiled)
}

type Mode int

const (
	// Normal reads the cache, and saves the queries that aren't there
	Normal Mode = iota
	// OnlyCache returns ErrCacheMiss if the query isn't in the cache
	OnlyCache
	// OnlyCompile doesn't read the cache
	OnlyCompile
)

type Config struct {
	// Extends has the functions, schemas, queries, limits, cache and mode to reuse
	Extends   *QMap
	Functions map[string]Func
	Schemas   string
	Queries   string
	// DefaultSchema is used when a query doesn't have WithSchema
	DefaultSchema string
	Limits        Limits
	Cache         Cache
	Mode          Mode
}

// QMap is safe for concurrent use
type QMap struct {
	extends       *QMap
	functions     map[string]Func
	schemas       map[string]*named
	queries       map[string]*named
	defaultSchema string
	limits        Limits
	cache         Cache
	mode          Mode
}

// named is a schema or a predefined query
type named struct {
	definitions  []*node
	hasFunctions bool
}

func New(config Config) (*QMap, error) {
	q := &QMap{
		extends:       config.Extends,
		functions:     config.Functions,
		defaultSchema: config.DefaultSchema,
		limits:        config.Limits.or(defaultLimits),
		cache:         config.Cache,
		mode:          config.Mode,
	}
	if parent := config.Extends; parent != nil {
		q.limits = config.Limits.or(parent.limits)
		if q.cache == nil {
			q.cache = parent.cache
		}
		if q.mode == Normal {
			q.mode = parent.mode
		}
	}

	var err error
	if q.schemas, err = q.load("schemas", config.Schemas); err != nil {
		return nil, err
	}
	if q.queries, err = q.load("queries", config.Queries); err != nil {
		return nil, err
	}
	return q, nil
}

func (q *QMap) load(name, source string) (map[string]*named, error) {
	r, err := parse(source, noLimits)
	if err == nil {
		err = q.checkFunctions(r)
	}
	if err != nil {
		return nil, fmt.Errorf("Invalid %s: %w", name, err)
	}

	result := map[string]*named{}
	if len(r.definitions) == 0 {
		return result, nil
	}

	for _, n := range r.definitions {
		switch n.kind {
		case nodeSelect:
			result[n.name] = &named{n.definitions, containsFunction(r.definitions, nil)}
		default:
			return nil, fmt.Errorf("Invalid %s: each definition must be like name { ... }", name)
		}
	}
	return result, nil
}

func (q *QMap) findFunction(name string) Func {
	for ; q != nil; q = q.extends {
		if fn := q.functions[name]; fn != nil {
			return fn
		}
	}
	return nil
}

func (q *QMap) findSchema(name string) *named {
	for ; q != nil; q = q.extends {
		if schema := q.schemas[name]; schema != nil {
			return schema
		}
	}
	return nil
}

func (q *QMap) findQuery(name string) *named {
	for ; q != nil; q = q.extends {
		if query := q.queries[name]; query != nil {
			return query
		}
	}
	return nil
}

func (q *QMap) checkFunctions(r root) error {
	var unknown []string

	var visit func(nodes []*node)
	visit = func(nodes []*node) {
		for _, n := range nodes {
			if n.kind == nodeFunction && q.findFunction(n.name) == nil && !slices.Contains(unknown, n.name) {
				unknown = append(unknown, n.name)
			}
			if n.child != nil {
				visit([]*node{n.child})
			}
			visit(n.args)
			visit(n.definitions)
		}
	}
	visit(r.definitions)

	if len(unknown) == 0 {
		return nil
	}

	var names []string
	for parent := q; parent != nil; parent = parent.extends {
		for name := range parent.functions {
			names = append(names, name)
		}
	}
	slices.Sort(names)
	available := strings.Join(slices.Compact(names), ", ")
	if available == "" {
		available = "(none)"
	}

	for i, name := range unknown {
		unknown[i] = fmt.Sprintf("Function %s not found, use one of: %s", name, available)
	}
	return &QueryError{strings.Join(unknown, "; ")}
}

// Compiled is a query without the options of the call, it's what the cache saves
type Compiled struct {
	root  root
	index func() *index
}

type options struct {
	schema    *string
	variables map[string]any
	mode      Mode
}

type Option func(*options)

// WithSchema limits the query. An unknown name, or an empty one, is an error
func WithSchema(name string) Option { return func(o *options) { o.schema = &name } }

// WithVariables has the values of the names with "@"
func WithVariables(variables map[string]any) Option {
	return func(o *options) { o.variables = variables }
}

func WithMode(mode Mode) Option { return func(o *options) { o.mode = mode } }

// Compile prepares a query. An empty query returns everything that the schema allows
func (q *QMap) Compile(query string, opts ...Option) (*Query, error) {
	o := options{mode: q.mode}
	if q.defaultSchema != "" {
		o.schema = &q.defaultSchema
	}
	for _, option := range opts {
		option(&o)
	}

	result := &Query{qmap: q, variables: o.variables}
	if o.schema != nil {
		if result.schema = q.findSchema(*o.schema); result.schema == nil {
			return nil, &schemaError{*o.schema}
		}
	}

	var err error
	if result.compiled, err = q.compile(query, o.mode); err != nil {
		return nil, err
	}
	if name := result.compiled.root.query; name != "" {
		if result.query = q.findQuery(name); result.query == nil {
			return nil, &QueryError{fmt.Sprintf("Query %s not found", name)}
		}
	}
	if err := q.checkFunctions(result.compiled.root); err != nil {
		return nil, err
	}
	result.usage = sync.OnceValue(result.readUsage)
	return result, nil
}

func (q *QMap) compile(query string, mode Mode) (*Compiled, error) {
	useCache := q.cache != nil && query != ""
	if useCache && mode != OnlyCompile {
		if compiled, found := q.cache.Get(query); found {
			return compiled, nil
		}
		if mode == OnlyCache {
			return nil, ErrCacheMiss
		}
	}

	r, err := parse(query, q.limits)
	if err != nil {
		return nil, err
	}

	compiled := &Compiled{r, sync.OnceValue(func() *index { return newUsage(r.definitions, everything, true).index })}
	if useCache {
		q.cache.Set(query, compiled)
	}
	return compiled, nil
}

// Query is a compiled query with its schema and variables. It's safe for concurrent use
type Query struct {
	qmap      *QMap
	compiled  *Compiled
	schema    *named
	query     *named
	variables map[string]any
	usage     func() usage
}

// readUsage goes from the query of the client to the schema, the opposite order of the data: each one
// only needs what the next one reads
func (q *Query) readUsage() usage {
	result := usage{q.compiled.index(), map[*node]bool{}}
	for _, step := range []*named{q.query, q.schema} {
		if step != nil {
			used := newUsage(step.definitions, result.index, false)
			maps.Copy(result.functions, used.functions)
			result.index = used.index
		}
	}
	return result
}

// Includes reports if the result needs a field of the input, given the schema and the query.
// Use it to avoid joins and other work, e.g. Includes("provider", "address")
func (q *Query) Includes(path ...string) bool {
	return q.usage().index.includes(path)
}

// Apply returns the selected fields of a map, a struct or a list of them. The input isn't modified,
// but the values without a selection are shared with the result
func (q *Query) Apply(target any) (any, error) {
	e := &execution{functions: q.qmap, variables: q.variables, limit: q.qmap.limits.MaxOperations}

	if q.schema != nil && q.schema.hasFunctions || q.query != nil && q.query.hasFunctions {
		// Includes said that their fields aren't needed, so they could be missing
		e.usedFunctions = q.usage().functions
	}

	var err error
	if q.schema != nil {
		if target, err = e.run(q.schema.definitions, target); err != nil {
			return nil, err
		}
	}
	if q.query != nil {
		if target, err = e.run(q.query.definitions, target); err != nil {
			return nil, err
		}
	}
	e.usedFunctions = nil
	return e.run(q.compiled.root.definitions, target)
}

// ApplyOver replaces the value in the path with its selected fields, and returns the same target
func (q *Query) ApplyOver(target map[string]any, path ...string) (any, error) {
	if len(path) == 0 {
		return q.Apply(target)
	}

	parent := target
	for _, name := range path[:len(path)-1] {
		next, ok := parent[name].(map[string]any)
		if !ok {
			return nil, fmt.Errorf("%s must be a map[string]any", name)
		}
		parent = next
	}

	last := path[len(path)-1]
	result, err := q.Apply(parent[last])
	if err != nil {
		return nil, err
	}
	parent[last] = result
	return target, nil
}
