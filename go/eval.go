package qmap

import (
	"errors"
	"fmt"
)

type execution struct {
	functions *Engine
	variables map[string]any
	// input that "&." reads, it's the current result inside %{}
	global     any
	result     *Object
	operations int
	limit      int
	// the others return nil, all are executed if it's nil
	usedFunctions map[*node]bool
	// free space for the next objects, a list needs many
	objects []Object
	fields  []objectField
}

func (e *execution) newObject(size int) *Object {
	if len(e.objects) == cap(e.objects) {
		e.objects = make([]Object, 0, min(2*cap(e.objects)+1, 128))
	}
	if len(e.fields)+size > cap(e.fields) {
		e.fields = make([]objectField, 0, max(size, min(2*cap(e.fields), 512)))
	}

	start := len(e.fields)
	e.fields = e.fields[:start+size]
	e.objects = append(e.objects, Object{fields: e.fields[start : start : start+size]})
	return &e.objects[len(e.objects)-1]
}

// run applies the definitions to the input, or to each item if it's a list
func (e *execution) run(definitions []*node, target any) (any, error) {
	if target = normalize(target); len(definitions) == 0 || target == nil {
		return target, nil
	}

	apply := func(item any) (any, error) {
		if item == nil {
			return nil, nil
		}
		e.global = item
		e.result = e.newObject(len(definitions))
		return e.fill(e.result, definitions, item)
	}

	if list, isList, err := mapItems(target, true, apply); isList {
		return list, err
	}
	return apply(target)
}

func (e *execution) selectItems(definitions []*node, target any) (any, error) {
	if len(definitions) == 0 || target == nil {
		return target, nil
	}

	list, isList, err := mapItems(target, true, func(item any) (any, error) { return e.object(definitions, item) })
	if isList {
		return list, err
	}
	return e.object(definitions, target)
}

func (e *execution) object(definitions []*node, target any) (any, error) {
	if len(definitions) == 0 || target == nil {
		return target, nil
	}
	return e.fill(e.newObject(len(definitions)), definitions, target)
}

func (e *execution) count(nodes int) error {
	if e.operations += nodes; exceeds(e.operations, e.limit) {
		return errors.New("The query exceeds the maximum number of operations")
	}
	return nil
}

func (e *execution) fill(result *Object, definitions []*node, target any) (any, error) {
	if err := e.count(len(definitions)); err != nil {
		return nil, err
	}

	for _, n := range definitions {
		switch n.kind {
		case nodeAll:
			copyFields(result, target)
		case nodeExclude:
			result.remove(n.name)
		default:
			value, err := e.eval(n, target, result)
			if err != nil {
				return nil, err
			}
			result.set(n.alias, value)
		}
	}
	return result, nil
}

// eval returns the value of a node, result is the closest object that is being filled
func (e *execution) eval(n *node, target any, result *Object) (any, error) {
	switch n.kind {
	case nodeSelect:
		return e.selectItems(n.definitions, readField(target, n.name))
	case nodeAccess:
		return e.access(n, target, n.keys)
	case nodeGlobal:
		return e.access(n, e.global, n.keys)
	case nodeNewObject:
		return e.selectItems(n.definitions, target)
	case nodeFunction:
		return e.call(n, target, result)
	case nodeLiteral:
		return n.value, nil
	case nodeVariable:
		return normalize(e.variables[n.name]), nil
	case nodeOnResult:
		global := e.global
		e.global = e.result
		value, err := e.eval(n.child, result, result)
		e.global = global
		return value, err
	}
	return nil, fmt.Errorf("unexpected node %d", n.kind)
}

func (e *execution) access(n *node, target any, keys []string) (any, error) {
	for i, key := range keys {
		if target == nil {
			return nil, nil
		}

		target = readField(target, key)
		// the selection reads the items, but the result needs the original values
		byReference := len(keys) > i+1 || len(n.definitions) > 0
		list, isList, err := mapItems(target, byReference, func(item any) (any, error) {
			return e.access(n, item, keys[i+1:])
		})
		if isList {
			return list, err
		}
	}
	return e.object(n.definitions, target)
}

func (e *execution) call(n *node, target any, result *Object) (any, error) {
	if e.usedFunctions != nil && !e.usedFunctions[n] {
		return nil, nil
	}

	fn := e.functions.findFunction(n.name)
	if fn == nil {
		return nil, fmt.Errorf("Function %s not found", n.name)
	}

	if err := e.count(len(n.args)); err != nil {
		return nil, err
	}

	args := make([]any, len(n.args))
	for i, arg := range n.args {
		var err error
		if args[i], err = e.eval(arg, target, result); err != nil {
			return nil, err
		}
	}

	value, err := e.callItems(n, fn, args)
	if err != nil {
		return nil, err
	}
	return e.selectItems(n.definitions, normalize(value))
}

func (e *execution) callItems(n *node, fn Function, args []any) (any, error) {
	call := func(args []any) (any, error) {
		value, err := fn(args...)
		if err != nil {
			return nil, fmt.Errorf("function %s: %w", n.name, err)
		}
		return value, nil
	}

	if n.items < 0 {
		return call(args)
	}
	if args[n.items] == nil {
		return nil, nil
	}

	list, isList, err := mapItems(args[n.items], false, func(item any) (any, error) {
		itemArgs := append([]any(nil), args...)
		itemArgs[n.items] = item
		return call(itemArgs)
	})
	if !isList {
		return nil, fmt.Errorf(`The argument %d of %s must be an array, because it has "[]"`, n.items+1, n.name)
	}
	return list, err
}
