package apperror

import "reflect"

// ExtensionSpec declares one extension member a problem may carry: its snake_case name and JSON type.
type ExtensionSpec struct {
	name     string
	jsonType string
}

// Name returns the wire name of the extension member.
func (s ExtensionSpec) Name() string { return s.name }

// JSONType returns "string", "integer", "boolean" or "array".
func (s ExtensionSpec) JSONType() string { return s.jsonType }

// ExtensionType lists the Go types an extension member may hold; decimals and IDs travel as strings.
type ExtensionType interface {
	~string | ~int64 | ~bool | ~[]string
}

// Extension is a typed key for one extension member.
type Extension[T ExtensionType] struct {
	spec ExtensionSpec
}

// NewExtension declares a typed extension member named name.
func NewExtension[T ExtensionType](name string) Extension[T] {
	return Extension[T]{spec: ExtensionSpec{name: name, jsonType: jsonTypeOf[T]()}}
}

// Spec returns the declaration DefineProblem takes.
func (e Extension[T]) Spec() ExtensionSpec { return e.spec }

// Value sets the member on the occurrence Problem.New builds.
func (e Extension[T]) Value(value T) Option {
	return func(built *Error) {
		built.extensions = append(built.extensions, ExtensionValue{name: e.spec.name, value: value})
	}
}

// ExtensionValue is one extension member set on an occurrence.
type ExtensionValue struct {
	name  string
	value any
}

// Name returns the wire name of the member.
func (v ExtensionValue) Name() string { return v.name }

// Value returns the member's value.
func (v ExtensionValue) Value() any { return v.value }

func jsonTypeOf[T ExtensionType]() string {
	jsonType, ok := jsonTypeByKind[reflect.TypeFor[T]().Kind()]
	if !ok {
		return "string"
	}

	return jsonType
}

var jsonTypeByKind = map[reflect.Kind]string{
	reflect.Int64: "integer",
	reflect.Bool:  "boolean",
	reflect.Slice: "array",
}
