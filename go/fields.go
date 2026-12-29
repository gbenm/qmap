package qmap

import (
	"fmt"
	"slices"
	"strings"
)

// shape has the fields that an object can have. A nil one can have any field
type shape struct {
	names  []string
	fields map[string]*shape
	// it has "..." of something that can have any field
	open bool
}

func (s *shape) find(name string) (field *shape, exists bool) {
	if s == nil {
		return nil, true
	}
	field, exists = s.fields[name]
	return field, exists || s.open
}

func (s *shape) set(name string, field *shape) {
	if _, found := s.fields[name]; !found {
		s.names = append(s.names, name)
	}
	s.fields[name] = field
}

func (s *shape) remove(name string) {
	if _, found := s.fields[name]; found {
		delete(s.fields, name)
		s.names = slices.DeleteFunc(s.names, func(other string) bool { return other == name })
	}
}

func (s *shape) copyAll(source *shape) {
	if source == nil || source.open {
		// the source could replace any of the previous fields
		s.open = true
		for name := range s.fields {
			s.fields[name] = nil
		}
	}
	if source != nil {
		for _, name := range source.names {
			s.set(name, source.fields[name])
		}
	}
}

// fieldChecker compares a query with the fields that its input can have, without the data
type fieldChecker struct {
	// what "&." reads, it's the result inside of "%{}"
	global, result *shape
	unknown        []string
	// the result doesn't have the unknown fields, so the next query can't use them
	omitUnknown bool
}

func (c *fieldChecker) readBlock(nodes []*node, input *shape, path []string) *shape {
	// without definitions the result is the input
	if len(nodes) == 0 {
		return input
	}

	output := &shape{fields: map[string]*shape{}}
	if c.result == nil {
		c.result = output
	}

	for _, n := range nodes {
		switch n.kind {
		case nodeAll:
			output.copyAll(input)
		case nodeExclude:
			_, isResult := output.find(n.name)
			if _, exists := input.find(n.name); !exists && !isResult {
				c.report(input, append(slices.Clone(path), n.name))
			}
			output.remove(n.name)
		default:
			value, exists := c.readValue(n, input, output, path)
			if exists || !c.omitUnknown {
				output.set(n.alias, value)
			} else {
				output.remove(n.alias)
			}
		}
	}
	return output
}

func (c *fieldChecker) readValue(n *node, input, output *shape, path []string) (value *shape, exists bool) {
	switch n.kind {
	case nodeSelect, nodeAccess:
		return c.readField(n, input, path)
	case nodeGlobal:
		return c.readField(n, c.global, nil)
	case nodeNewObject:
		return c.readBlock(n.definitions, input, path), true
	case nodeFunction:
		exists = true
		for _, arg := range n.args {
			_, argExists := c.readValue(arg, input, output, path)
			exists = exists && argExists
		}
		// a function can return any field
		return c.readBlock(n.definitions, nil, nil), exists
	case nodeOnResult:
		global := c.global
		c.global = c.result
		value, exists = c.readValue(n.child, output, output, path)
		c.global = global
		return value, exists
	}
	return nil, true
}

func (c *fieldChecker) readField(n *node, source *shape, path []string) (value *shape, exists bool) {
	path = slices.Clone(path)
	for _, key := range n.keys {
		path = append(path, key)
		field, exists := source.find(key)
		if !exists {
			c.report(source, path)
			return nil, false
		}
		source = field
	}

	if len(n.indexDefinitions) > 0 {
		c.readBlock(n.indexDefinitions, source, path)
	}
	return c.readBlock(n.definitions, source, path), true
}

func (c *fieldChecker) report(source *shape, path []string) {
	available := strings.Join(source.names, ", ")
	if available == "" {
		available = "(none)"
	}

	message := fmt.Sprintf("%s doesn't exist. Available: %s", strings.Join(path, "."), available)
	if !slices.Contains(c.unknown, message) {
		c.unknown = append(c.unknown, message)
	}
}

func readUnknownFields(schema, query *named, nodes []*node) []string {
	var input *shape
	if schema != nil {
		input = schema.shape()
	}

	if query != nil {
		c := fieldChecker{global: input, omitUnknown: true}
		output := c.readBlock(query.definitions, input, nil)
		if len(nodes) == 0 {
			return c.unknown
		}
		input = output
	}

	c := fieldChecker{global: input}
	c.readBlock(nodes, input, nil)
	return c.unknown
}
