package response

import (
	"github.com/swaggest/jsonschema-go"
)

// OptionalFloat is a nullable number that can also be absent: the zero value is absent (omitted by `omitzero`), a
// present value is a Python float or null. A column the table may not have yet uses it, so a v1 body stays
// byte-identical until the column exists.
type OptionalFloat struct {
	present bool
	value   *Float
}

// NullableFloat returns a present OptionalFloat: the number of value, or null when value is nil.
func NullableFloat(value *float64) OptionalFloat {
	return OptionalFloat{present: true, value: FloatPtr(value)}
}

// IsZero reports an absent value; encoding/json calls it for `omitzero`.
func (o OptionalFloat) IsZero() bool { return !o.present }

// MarshalJSON writes null or the Python repr of the number.
func (o OptionalFloat) MarshalJSON() ([]byte, error) {
	if o.value == nil {
		return []byte("null"), nil
	}

	return o.value.MarshalJSON()
}

// JSONSchema documents the member as number or null for the OpenAPI document.
func (OptionalFloat) JSONSchema() (jsonschema.Schema, error) {
	var schema jsonschema.Schema

	schema.WithType(jsonschema.Type{SliceOfSimpleTypeValues: []jsonschema.SimpleType{jsonschema.Number, jsonschema.Null}})

	return schema, nil
}
