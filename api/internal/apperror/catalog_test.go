package apperror

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNewCatalogIncludesGenericProblemsSortedBySlug(t *testing.T) {
	t.Parallel()

	module := DefineProblem(KindConflict, "unknown-chart", "Unknown chart")

	catalog, err := NewCatalog([]*Problem{module})

	require.NoError(t, err)
	assert.Len(t, catalog.All(), len(Problems())+1)
	assert.IsIncreasing(t, slugs(catalog.All()))

	found, ok := catalog.Lookup("unknown-chart")
	assert.True(t, ok)
	assert.Same(t, module, found)
}

func TestNewCatalogRejectsInvalidProblems(t *testing.T) {
	t.Parallel()

	chartName := NewExtension[string]("chart_name")

	tests := []struct {
		name    string
		problem *Problem
		want    string
	}{
		{"when a slug repeats a generic one, returns a duplicate error", DefineProblem(KindNotFound, "not-found", "Again"), `duplicate slug "not-found"`},
		{"when a slug is not kebab-case, returns a slug error", DefineProblem(KindNotFound, "Not_Found", "Bad"), `slug "Not_Found" is not kebab-case`},
		{"when a title is empty, returns a title error", DefineProblem(KindNotFound, "empty-title", ""), `"empty-title": title is empty`},
		{"when a title ends with a period, returns a title error", DefineProblem(KindNotFound, "period-title", "Ends."), `"period-title": title ends with a period`},
		{"when a title holds an em dash, returns a title error", DefineProblem(KindNotFound, "dash-title", "A — B"), `"dash-title": title holds an em dash`},
		{"when an extension repeats, returns an extension error", DefineProblem(KindNotFound, "twice", "Twice", chartName.Spec(), chartName.Spec()), `"twice": extension "chart_name" is declared twice`},
		{"when an extension shadows a standard member, returns an extension error", DefineProblem(KindNotFound, "shadow", "Shadow", NewExtension[string]("detail").Spec()), `"shadow": extension "detail" shadows a standard member`},
		{"when a problem is nil, returns a nil error", nil, "nil problem"},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			_, err := NewCatalog([]*Problem{testCase.problem})

			require.Error(t, err)
			assert.Contains(t, err.Error(), testCase.want)
		})
	}
}

func slugs(problems []*Problem) []string {
	names := make([]string, 0, len(problems))
	for _, problem := range problems {
		names = append(names, problem.Slug())
	}

	return names
}
