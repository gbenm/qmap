package qmap

import (
	"cmp"
	"encoding/json"
	"fmt"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
)

type specCase struct {
	Name, Query, Schemas, Queries string
	Input, Output                 any
	Schema, Error                 *string
	Variables                     map[string]any
	Limits                        Limits
	Includes                      map[string]bool
	UnknownFields                 []string
}

// the same functions of spec/run.cjs
var specFunctions = map[string]Function{
	"upperCase": func(args ...any) (any, error) {
		return strings.ToUpper(args[0].(string)), nil
	},
	"concat": func(args ...any) (any, error) {
		text := ""
		for _, arg := range args {
			if arg != nil {
				text += fmt.Sprint(arg)
			}
		}
		return text, nil
	},
	"add": func(args ...any) (any, error) {
		return args[0].(float64) + args[1].(float64), nil
	},
	"take": func(args ...any) (any, error) {
		list := args[0].([]any)
		return list[:min(len(list), int(args[1].(float64)))], nil
	},
	"first": func(args ...any) (any, error) {
		return args[0].([]any)[0], nil
	},
	"list":   func(args ...any) (any, error) { return args, nil },
	"isNull": func(args ...any) (any, error) { return args[0] == nil, nil },
}

func (c specCase) run() (output any, includes map[string]bool, unknownFields []string, err error) {
	engine, err := New(Config{Functions: specFunctions, Schemas: c.Schemas, Queries: c.Queries, Limits: c.Limits})
	if err != nil {
		return nil, nil, nil, err
	}

	options := []Option{WithVariables(c.Variables)}
	if c.Schema != nil {
		options = append(options, WithSchema(*c.Schema))
	}

	query, err := engine.Compile(c.Query, options...)
	if err != nil {
		return nil, nil, nil, err
	}

	for path := range c.Includes {
		if includes == nil {
			includes = map[string]bool{}
		}
		includes[path] = query.Includes(strings.Split(path, ".")...)
	}

	output, err = query.Apply(c.Input)
	return output, includes, query.UnknownFields(), err
}

func TestSpec(t *testing.T) {
	// spec/fuzz.cjs uses this variable
	file := cmp.Or(os.Getenv("QMAP_CASES"), "../spec/cases.json")
	data, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}

	var cases []specCase
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}

	for _, c := range cases {
		t.Run(c.Name, func(t *testing.T) {
			output, includes, unknownFields, err := c.run()

			if c.Error != nil {
				if err == nil || err.Error() != *c.Error {
					t.Fatalf("\nexpected error %s\nreceived       %v", *c.Error, err)
				}
				return
			}

			if err != nil {
				t.Fatal(err)
			}
			if output = roundTrip(t, output); !reflect.DeepEqual(output, c.Output) {
				t.Errorf("\nexpected %v\nreceived %v", c.Output, output)
			}
			if !reflect.DeepEqual(includes, c.Includes) {
				t.Errorf("includes\nexpected %v\nreceived %v", c.Includes, includes)
			}
			if c.UnknownFields != nil && !slices.Equal(unknownFields, c.UnknownFields) {
				t.Errorf("unknown fields\nexpected %q\nreceived %q", c.UnknownFields, unknownFields)
			}
		})
	}
}

func roundTrip(t *testing.T, value any) (result any) {
	t.Helper()
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(data, &result); err != nil {
		t.Fatal(err)
	}
	return result
}
