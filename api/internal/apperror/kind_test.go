package apperror

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestKindString(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		kind Kind
		want string
	}{
		{"when the kind is internal, returns internal_error", KindInternal, "internal_error"},
		{"when the kind is malformed request, returns malformed_request", KindMalformedRequest, "malformed_request"},
		{"when the kind is validation, returns validation_error", KindValidation, "validation_error"},
		{"when the kind is timeout, returns timeout", KindTimeout, "timeout"},
		{"when the kind is out of range, returns unknown", Kind(200), "unknown"},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, testCase.want, testCase.kind.String())
		})
	}
}

func TestKindsListsEveryKindOnceWithAGenericProblem(t *testing.T) {
	t.Parallel()

	kinds := Kinds()

	assert.Len(t, kinds, int(KindTimeout)+1)

	covered := map[Kind]bool{}
	for _, problem := range Problems() {
		covered[problem.Kind()] = true
	}

	for _, kind := range kinds {
		assert.Truef(t, covered[kind], "kind %s has no generic problem", kind)
	}
}
