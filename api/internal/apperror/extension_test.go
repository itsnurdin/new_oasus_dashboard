package apperror

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

type (
	namedString string
	namedInt64  int64
	namedBool   bool
)

func TestExtensionJSONType(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		spec ExtensionSpec
		want string
	}{
		{"when T is string, returns string", NewExtension[string]("chart_name").Spec(), "string"},
		{"when T is int64, returns integer", NewExtension[int64]("count").Spec(), "integer"},
		{"when T is bool, returns boolean", NewExtension[bool]("active").Spec(), "boolean"},
		{"when T is a string slice, returns array", NewExtension[[]string]("names").Spec(), "array"},
		{"when T is a named string, returns string", NewExtension[namedString]("code").Spec(), "string"},
		{"when T is a named int64, returns integer", NewExtension[namedInt64]("total").Spec(), "integer"},
		{"when T is a named bool, returns boolean", NewExtension[namedBool]("flag").Spec(), "boolean"},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, testCase.want, testCase.spec.JSONType())
		})
	}
}

func TestExtensionValueIsCarriedByTheError(t *testing.T) {
	t.Parallel()

	chartName := NewExtension[string]("chart_name")
	problem := DefineProblem(KindValidation, "unknown-chart-name", "Unknown Chart Name", chartName.Spec())

	built := problem.New("The chart is not in the list.", chartName.Value("peth"))

	require.Len(t, built.Extensions(), 1)
	assert.Equal(t, "chart_name", built.Extensions()[0].Name())
	assert.Equal(t, "peth", built.Extensions()[0].Value())
}
