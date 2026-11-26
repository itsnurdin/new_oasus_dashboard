package apperror

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestViolationLocator(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name       string
		violation  Violation
		wantMember string
		wantName   string
	}{
		{"when built by Body, returns pointer", Body("#/lines/0/qty", "must be at least 1"), "pointer", "#/lines/0/qty"},
		{"when built by Param, returns parameter", Param("limit", "must be from 1 to 200"), "parameter", "limit"},
		{"when built by Header, returns header", Header("If-Match", "must be a quoted version"), "header", "If-Match"},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			member, name := testCase.violation.Locator()
			assert.Equal(t, testCase.wantMember, member)
			assert.Equal(t, testCase.wantName, name)
		})
	}
}

func TestPointer(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name     string
		segments []string
		want     string
	}{
		{"when given one member, returns a fragment pointer", []string{"name"}, "#/name"},
		{"when given a nested path, joins with slashes", []string{"lines", "0", "qty"}, "#/lines/0/qty"},
		{"when a member holds a slash or tilde, escapes it", []string{"a/b", "c~d"}, "#/a~1b/c~0d"},
		{"when given no segment, returns the root", nil, "#"},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, testCase.want, Pointer(testCase.segments...))
		})
	}
}
