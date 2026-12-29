package qmap

import (
	"encoding/json"
	"iter"
	"strconv"
)

// Object is an object of the result. Its JSON has the fields in the order of the query
type Object struct {
	fields []objectField
	// positions of the names, only for the objects with many fields
	positions map[string]int
}

type objectField struct {
	name  string
	value any
}

// removedField is the value of the fields that "!" removed, so the others don't move
type removedField struct{}

const maxFieldsWithoutPositions = 16

// Get returns nil if the object doesn't have the field
func (o *Object) Get(name string) any {
	if i := o.find(name); i >= 0 {
		return o.fields[i].value
	}
	return nil
}

// All returns the names and the values, in order
func (o *Object) All() iter.Seq2[string, any] {
	return func(yield func(string, any) bool) {
		for _, field := range o.fields {
			if field.value != (removedField{}) && !yield(field.name, field.value) {
				return
			}
		}
	}
}

func (o *Object) find(name string) int {
	if o.positions != nil {
		if i, found := o.positions[name]; found {
			return i
		}
		return -1
	}
	for i := range o.fields {
		if o.fields[i].name == name && o.fields[i].value != (removedField{}) {
			return i
		}
	}
	return -1
}

func (o *Object) set(name string, value any) {
	if i := o.find(name); i >= 0 {
		o.fields[i].value = value
		return
	}

	o.fields = append(o.fields, objectField{name, value})
	if o.positions != nil {
		o.positions[name] = len(o.fields) - 1
	} else if len(o.fields) > maxFieldsWithoutPositions {
		o.positions = make(map[string]int, 2*len(o.fields))
		for i, field := range o.fields {
			if field.value != (removedField{}) {
				o.positions[field.name] = i
			}
		}
	}
}

func (o *Object) remove(name string) {
	if i := o.find(name); i >= 0 {
		o.fields[i].value = removedField{}
		delete(o.positions, name)
	}
}

func (o *Object) MarshalJSON() ([]byte, error) {
	return appendJSON(make([]byte, 0, 32*len(o.fields)+2), o)
}

// appendJSON writes the nested objects directly, encoding/json would check them again in each level
func appendJSON(data []byte, value any) ([]byte, error) {
	var err error
	switch v := value.(type) {
	case nil:
		return append(data, "null"...), nil
	case bool:
		return strconv.AppendBool(data, v), nil
	case int:
		return strconv.AppendInt(data, int64(v), 10), nil
	case string:
		return appendString(data, v)
	case *Object:
		data = append(data, '{')
		start := len(data)
		for i := range v.fields {
			field := &v.fields[i]
			if field.value == (removedField{}) {
				continue
			}
			if len(data) > start {
				data = append(data, ',')
			}
			if data, err = appendString(data, field.name); err != nil {
				return nil, err
			}
			if data, err = appendJSON(append(data, ':'), field.value); err != nil {
				return nil, err
			}
		}
		return append(data, '}'), nil
	case []any:
		if v == nil {
			break
		}
		data = append(data, '[')
		for i, item := range v {
			if i > 0 {
				data = append(data, ',')
			}
			if data, err = appendJSON(data, item); err != nil {
				return nil, err
			}
		}
		return append(data, ']'), nil
	}

	other, err := json.Marshal(value)
	return append(data, other...), err
}

func appendString(data []byte, text string) ([]byte, error) {
	if isPlainText(text) {
		return append(append(append(data, '"'), text...), '"'), nil
	}
	escaped, err := json.Marshal(text)
	return append(data, escaped...), err
}

// isPlainText is false if encoding/json could escape the text
func isPlainText(text string) bool {
	for i := range len(text) {
		if c := text[i]; c < ' ' || c > '~' || c == '"' || c == '\\' || c == '<' || c == '>' || c == '&' {
			return false
		}
	}
	return true
}
