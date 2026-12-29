package qmap

import "slices"

// index has the fields of the input that a query reads
type index struct {
	fields map[string]*index
	all    bool
	// fields that "..." doesn't include
	exclude map[string]bool
}

func (i *index) field(path ...string) *index {
	for _, name := range path {
		next := i.fields[name]
		if next == nil {
			next = &index{}
			if i.fields == nil {
				i.fields = map[string]*index{}
			}
			i.fields[name] = next
		}
		i = next
	}
	return i
}

func (i *index) includes(path []string) bool {
	for _, name := range path {
		if i.all && !i.exclude[name] {
			return true
		}
		if i = i.fields[name]; i == nil {
			return false
		}
	}
	return true
}

var everything = &index{all: true}

func (i *index) add(source *index) {
	for name, field := range source.fields {
		i.field(name).add(field)
	}
	if !source.all {
		return
	}

	// a field isn't needed only if everyone excludes it
	exclude := map[string]bool{}
	for name := range source.exclude {
		field := i.fields[name]
		isComplete := field != nil && field.all && len(field.exclude) == 0
		if !isComplete && (!i.all || i.exclude[name]) {
			exclude[name] = true
		}
	}
	i.all, i.exclude = true, exclude
}

// take removes a field and returns it, or nil
func (i *index) take(name string) *index {
	field := i.fields[name]
	if i.all && !i.exclude[name] {
		field = everything
	}
	delete(i.fields, name)
	if i.all {
		if i.exclude == nil {
			i.exclude = map[string]bool{}
		}
		i.exclude[name] = true
	}
	return field
}

type usage struct {
	// fields of the input that the definitions need
	index *index
	// functions whose result is used
	functions map[*node]bool
}

// newUsage receives the fields of the result that are needed. With keepUseless all the definitions are
// needed, because the query of the client always executes them
func newUsage(nodes []*node, output *index, keepUseless bool) usage {
	executed := map[*node]bool{}
	for {
		input := &index{}
		r := usageReader{global: input, functions: map[*node]bool{}, executed: executed, keepUseless: keepUseless}
		r.readBlock(nodes, output, input)

		// the spreads share the functions, so one can be useful in a place and useless in another
		if keepUseless || len(r.functions) == len(executed) {
			return usage{input, r.functions}
		}
		executed = r.functions
	}
}

// usageReader goes from the last definition to the first, with the fields of the result that are still
// needed: a definition is useless if nobody needs its field, or if a later one replaces it
type usageReader struct {
	// what "&." reads, it's the result inside of "%{}"
	global, result      *index
	functions, executed map[*node]bool
	keepUseless         bool
}

func (r *usageReader) readBlock(nodes []*node, output, input *index) {
	// without definitions the result is the input
	if len(nodes) == 0 {
		input.add(output)
		return
	}

	needed := &index{}
	needed.add(output)
	if r.result == nil {
		r.result = needed
	}

	for _, n := range slices.Backward(nodes) {
		switch n.kind {
		case nodeAll:
			// the previous fields are still needed, because the input could not have them
			input.add(needed)
		case nodeExclude:
			needed.take(n.name)
		default:
			field := needed.take(n.alias)
			if field == nil && (r.keepUseless || len(r.executed) > 0 && containsFunction([]*node{n}, r.executed)) {
				field = everything
			}
			if field != nil {
				r.readValue(n, field, input, needed)
			}
		}
	}
}

func (r *usageReader) readValue(n *node, output, input, result *index) {
	switch n.kind {
	case nodeSelect:
		r.readField(n, output, input.field(n.name))
	case nodeAccess:
		r.readField(n, output, input.field(n.keys...))
	case nodeGlobal:
		r.readField(n, output, r.global.field(n.keys...))
	case nodeNewObject:
		r.readBlock(n.definitions, output, input)
	case nodeFunction:
		r.functions[n] = true
		// it reads what the function returns, but "&." still reads the input
		r.readBlock(n.definitions, output, &index{})
		for _, arg := range n.args {
			r.readValue(arg, everything, input, result)
		}
	case nodeOnResult:
		global := r.global
		r.global = r.result
		r.readValue(n.child, output, result, result)
		r.global = global
	}
}

func (r *usageReader) readField(n *node, output, field *index) {
	if len(n.indexDefinitions) > 0 {
		r.readBlock(n.indexDefinitions, everything, field)
	} else {
		r.readBlock(n.definitions, output, field)
	}
}

// containsFunction looks for some functions, or for any if it's nil
func containsFunction(nodes []*node, functions map[*node]bool) bool {
	return slices.ContainsFunc(nodes, func(n *node) bool {
		return n.kind == nodeFunction && (functions == nil || functions[n]) ||
			containsFunction(n.definitions, functions) || containsFunction(n.args, functions) ||
			n.child != nil && containsFunction([]*node{n.child}, functions)
	})
}
