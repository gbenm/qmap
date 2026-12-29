package qmap

import "errors"

var (
	ErrSchemaNotFound = errors.New("x")
	ErrCacheMiss      = errors.New("x")
	errTodo           = errors.New("not implemented")
)

type Func func(args ...any) (any, error)
type Mode int
type Option func()
type Compiled struct{}
type QueryError struct{}
type Limits struct{ MaxLength, MaxDepth, MaxNodes, MaxOperations int }
type Cache interface {
	Get(string) (*Compiled, bool)
	Set(string, *Compiled)
}
type Config struct {
	Extends                         *QMap
	Functions                       map[string]Func
	Schemas, Queries, DefaultSchema string
	Limits                          Limits
	Cache                           Cache
}
type QMap struct{}
type Query struct{}

const (
	OnlyCache Mode = iota
	OnlyCompile
)

func (QueryError) Error() string                              { return "" }
func New(Config) (*QMap, error)                               { return &QMap{}, nil }
func WithMode(Mode) Option                                    { return nil }
func WithSchema(string) Option                                { return nil }
func WithVariables(map[string]any) Option                     { return nil }
func (*QMap) Compile(string, ...Option) (*Query, error)       { return &Query{}, nil }
func (*Query) Includes(...string) bool                        { return false }
func (*Query) Apply(any) (any, error)                         { return nil, errTodo }
func (*Query) ApplyOver(map[string]any, ...string) (any, error) { return nil, errTodo }
