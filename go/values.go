package qmap

import (
	"encoding"
	"encoding/json"
	"maps"
	"reflect"
	"slices"
	"strings"
	"sync"
)

// The input can have the values of encoding/json, or structs, which are read by their json names.

// normalize returns nil for the values that are null in JSON
func normalize(value any) any {
	switch v := value.(type) {
	case nil, string, bool, float64, int, *Object:
		return value
	case map[string]any:
		if v == nil {
			return nil
		}
		return value
	case []any:
		if v == nil {
			return nil
		}
		return value
	}

	switch v := reflect.ValueOf(value); v.Kind() {
	case reflect.Pointer, reflect.Map, reflect.Slice, reflect.Interface:
		if v.IsNil() {
			return nil
		}
	}
	return value
}

// readField returns nil if the value isn't an object or doesn't have the field
func readField(target any, name string) any {
	if object, ok := target.(*Object); ok {
		return object.Get(name)
	}
	if object, ok := target.(map[string]any); ok {
		return normalize(object[name])
	}

	v := indirect(reflect.ValueOf(target))
	switch v.Kind() {
	case reflect.Map:
		if v.Type().Key().Kind() != reflect.String {
			return nil
		}
		if field := v.MapIndex(reflect.ValueOf(name).Convert(v.Type().Key())); field.IsValid() {
			return normalize(field.Interface())
		}
	case reflect.Struct:
		if field, found := fieldsOf(v.Type()).byName[name]; found {
			if value, err := v.FieldByIndexErr(field.index); err == nil {
				return normalize(value.Interface())
			}
		}
	}
	return nil
}

// copyFields does nothing if the value isn't an object
func copyFields(result *Object, target any) {
	switch object := target.(type) {
	case *Object:
		for name, value := range object.All() {
			result.set(name, value)
		}
		return
	case map[string]any:
		for _, name := range slices.Sorted(maps.Keys(object)) {
			result.set(name, object[name])
		}
		return
	}

	v := indirect(reflect.ValueOf(target))
	switch v.Kind() {
	case reflect.Map:
		if v.Type().Key().Kind() == reflect.String {
			keys := v.MapKeys()
			slices.SortFunc(keys, func(a, b reflect.Value) int { return strings.Compare(a.String(), b.String()) })
			for _, key := range keys {
				result.set(key.String(), v.MapIndex(key).Interface())
			}
		}
	case reflect.Struct:
		fields := fieldsOf(v.Type())
		for _, name := range fields.names {
			field := fields.byName[name]
			value, err := v.FieldByIndexErr(field.index)
			if err == nil && !(field.omitEmpty && isEmpty(value)) {
				result.set(name, value.Interface())
			}
		}
	}
}

// mapItems calls fn with each item, or returns false if the value isn't a list.
// With byReference the structs aren't copied, fn receives pointers
func mapItems(value any, byReference bool, fn func(item any) (any, error)) ([]any, bool, error) {
	if _, ok := value.(*Object); ok {
		return nil, false, nil
	}
	if list, ok := value.([]any); ok {
		result := make([]any, len(list))
		for i, item := range list {
			var err error
			if result[i], err = fn(normalize(item)); err != nil {
				return nil, true, err
			}
		}
		return result, true, nil
	}

	v := reflect.ValueOf(value)
	if kind := v.Kind(); kind != reflect.Pointer && kind != reflect.Slice && kind != reflect.Array {
		return nil, false, nil
	}
	v = indirect(v)
	kind := v.Kind()
	isBytes := kind == reflect.Slice && v.Type().Elem().Kind() == reflect.Uint8
	if kind != reflect.Slice && kind != reflect.Array || isBytes || isScalar(v.Type()) {
		return nil, false, nil
	}

	byReference = byReference && kind == reflect.Slice && v.Type().Elem().Kind() == reflect.Struct
	result := make([]any, v.Len())
	for i := range result {
		item := v.Index(i)
		if byReference {
			item = item.Addr()
		}
		var err error
		if result[i], err = fn(normalize(item.Interface())); err != nil {
			return nil, true, err
		}
	}
	return result, true, nil
}

func indirect(v reflect.Value) reflect.Value {
	for v.Kind() == reflect.Pointer || v.Kind() == reflect.Interface {
		v = v.Elem()
	}
	return v
}

func isEmpty(v reflect.Value) bool {
	switch v.Kind() {
	case reflect.Array, reflect.Map, reflect.Slice, reflect.String:
		return v.Len() == 0
	case reflect.Struct:
		return false
	}
	return v.IsZero()
}

type structField struct {
	index     []int
	omitEmpty bool
}

type structFields struct {
	byName map[string]structField
	names  []string
}

var structCache sync.Map

var (
	jsonMarshaler = reflect.TypeFor[json.Marshaler]()
	textMarshaler = reflect.TypeFor[encoding.TextMarshaler]()
)

// isScalar is true for the types with their own JSON, e.g. time.Time
func isScalar(t reflect.Type) bool {
	pointer := reflect.PointerTo(t)
	return pointer.Implements(jsonMarshaler) || pointer.Implements(textMarshaler)
}

func fieldsOf(t reflect.Type) *structFields {
	if fields, found := structCache.Load(t); found {
		return fields.(*structFields)
	}

	fields := &structFields{byName: map[string]structField{}}
	if !isScalar(t) {
		addFields(fields, t, nil, map[reflect.Type]bool{})
	}
	cached, _ := structCache.LoadOrStore(t, fields)
	return cached.(*structFields)
}

func addFields(fields *structFields, t reflect.Type, parent []int, visited map[reflect.Type]bool) {
	if visited[t] {
		return
	}
	visited[t] = true
	defer delete(visited, t)

	for i := range t.NumField() {
		field := t.Field(i)
		tag := field.Tag.Get("json")
		if tag == "-" {
			continue
		}

		name, options, _ := strings.Cut(tag, ",")
		index := append(append([]int{}, parent...), i)

		if field.Anonymous && name == "" {
			embedded := field.Type
			if embedded.Kind() == reflect.Pointer {
				embedded = embedded.Elem()
			}
			if embedded.Kind() == reflect.Struct {
				// the exported fields of an unexported struct are also part of the JSON
				if field.IsExported() || field.Type.Kind() == reflect.Struct {
					addFields(fields, embedded, index, visited)
				}
				continue
			}
		}

		if !field.IsExported() {
			continue
		}
		if name == "" {
			name = field.Name
		}
		other, found := fields.byName[name]
		if !found {
			fields.names = append(fields.names, name)
		}
		if !found || len(index) < len(other.index) {
			fields.byName[name] = structField{index, strings.Contains(","+options+",", ",omitempty,")}
		}
	}
}
