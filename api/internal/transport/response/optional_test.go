package response

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type optionalBody struct {
	ID  int           `json:"id"`
	Cap OptionalFloat `json:"cap,omitzero"`
}

func TestOptionalFloatIsOmittedWhenAbsent(t *testing.T) {
	t.Parallel()

	encoded, err := Marshal(optionalBody{ID: 1})
	require.NoError(t, err)
	assert.JSONEq(t, `{"id":1}`, string(encoded), "no column, no key: the v1 body stays byte-identical")
}

func TestOptionalFloatIsNullWhenPresentButNull(t *testing.T) {
	t.Parallel()

	encoded, err := Marshal(optionalBody{ID: 1, Cap: NullableFloat(nil)})
	require.NoError(t, err)
	assert.Equal(t, `{"id":1,"cap":null}`, string(encoded))
}

func TestOptionalFloatWritesAPythonFloatIncludingZero(t *testing.T) {
	t.Parallel()

	four := 4.5
	zero := 0.0

	encoded, err := Marshal(optionalBody{ID: 1, Cap: NullableFloat(&four)})
	require.NoError(t, err)
	assert.Equal(t, `{"id":1,"cap":4.5}`, string(encoded))

	encoded, err = Marshal(optionalBody{ID: 2, Cap: NullableFloat(&zero)})
	require.NoError(t, err)
	assert.Equal(t, `{"id":2,"cap":0.0}`, string(encoded), "V = 0 is a real value, never null and never omitted")
}

func TestOptionalFloatDecodesBackAsANumberOrNull(t *testing.T) {
	t.Parallel()

	var body struct {
		Cap *float64 `json:"cap"`
	}

	encoded, err := Marshal(optionalBody{ID: 1, Cap: NullableFloat(nil)})
	require.NoError(t, err)
	require.NoError(t, json.Unmarshal(encoded, &body))
	assert.Nil(t, body.Cap)
}

func TestOptionalFloatDocumentsNumberOrNull(t *testing.T) {
	t.Parallel()

	schema, err := OptionalFloat{}.JSONSchema()
	require.NoError(t, err)

	encoded, err := json.Marshal(schema)
	require.NoError(t, err)
	assert.JSONEq(t, `{"type":["number","null"]}`, string(encoded))
}
