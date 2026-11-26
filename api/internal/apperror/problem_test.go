package apperror

import (
	"errors"
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"
)

var problemChartMismatch = DefineProblem(KindValidation, "chart-pair-mismatch", "Chart and pair do not match")

func TestProblemNewCarriesTheProblemAndDetail(t *testing.T) {
	t.Parallel()

	built := problemChartMismatch.New("The chart belongs to another pair.")

	assert.Same(t, problemChartMismatch, built.Problem())
	assert.Equal(t, KindValidation, built.Kind())
	assert.Equal(t, "The chart belongs to another pair.", built.Detail())
	assert.Equal(t, TypeBase+"chart-pair-mismatch", problemChartMismatch.TypeURI())
	assert.Empty(t, built.Origin())
}

func TestProblemMatches(t *testing.T) {
	t.Parallel()

	other := DefineProblem(KindValidation, "other", "Other")

	tests := []struct {
		name string
		err  error
		want bool
	}{
		{"when the error is the problem, returns true", problemChartMismatch.New("Detail."), true},
		{"when the problem is wrapped, returns true", fmt.Errorf("saving: %w", problemChartMismatch.New("Detail.")), true},
		{"when the error is another problem of the same kind, returns false", other.New("Detail."), false},
		{"when the error is a generic validation, returns false", Validation("Detail."), false},
		{"when the error is plain, returns false", errors.New("plain"), false},
		{"when the error is nil, returns false", nil, false},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, testCase.want, problemChartMismatch.Matches(testCase.err))
		})
	}
}

func TestProblemNewOfAServerFaultKindRecordsTheCaller(t *testing.T) {
	t.Parallel()

	fault := DefineProblem(KindUnavailable, "store-unavailable", "The store is unavailable right now")

	built := fault.New("Try again in a moment.", WithCause(errors.New("dial tcp: refused")))

	assert.Contains(t, built.Origin(), "apperror/problem_test.go:")
	assert.EqualError(t, built.Unwrap(), "dial tcp: refused")
}

func TestProblemExtensionsReturnsACopy(t *testing.T) {
	t.Parallel()

	chartName := NewExtension[string]("chart_name")
	problem := DefineProblem(KindValidation, "unknown-chart-name", "Unknown Chart Name", chartName.Spec())

	specs := problem.Extensions()
	specs[0] = ExtensionSpec{}

	assert.Equal(t, "chart_name", problem.Extensions()[0].Name())
}
