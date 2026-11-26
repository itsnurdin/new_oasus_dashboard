package apperror

import (
	"cmp"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
)

var slugPattern = regexp.MustCompile(`^[a-z][a-z0-9]*(-[a-z0-9]+)*$`)

var standardMembers = map[string]bool{"type": true, "title": true, "status": true, "detail": true, "instance": true, "errors": true}

// Catalog is the validated, immutable set of every problem the server can answer with.
type Catalog struct {
	problems []*Problem
	bySlug   map[string]*Problem
}

// NewCatalog validates the generic problems plus every group and returns them sorted by slug, or an error naming every defect.
func NewCatalog(groups ...[]*Problem) (*Catalog, error) {
	catalog := &Catalog{bySlug: map[string]*Problem{}}

	var defects []error

	for _, problem := range slices.Concat(append([][]*Problem{Problems()}, groups...)...) {
		if problem == nil {
			defects = append(defects, errors.New("nil problem"))

			continue
		}

		if _, taken := catalog.bySlug[problem.slug]; taken {
			defects = append(defects, fmt.Errorf("duplicate slug %q", problem.slug))

			continue
		}

		defects = append(defects, validateProblem(problem)...)
		catalog.bySlug[problem.slug] = problem
		catalog.problems = append(catalog.problems, problem)
	}

	if err := errors.Join(defects...); err != nil {
		return nil, fmt.Errorf("invalid problem catalog: %w", err)
	}

	slices.SortFunc(catalog.problems, func(left, right *Problem) int { return cmp.Compare(left.slug, right.slug) })

	return catalog, nil
}

func validateProblem(problem *Problem) []error {
	var defects []error

	if !slugPattern.MatchString(problem.slug) {
		defects = append(defects, fmt.Errorf("slug %q is not kebab-case", problem.slug))
	}

	switch {
	case problem.title == "":
		defects = append(defects, fmt.Errorf("%q: title is empty", problem.slug))
	case strings.HasSuffix(problem.title, "."):
		defects = append(defects, fmt.Errorf("%q: title ends with a period", problem.slug))
	case strings.Contains(problem.title, "—"):
		defects = append(defects, fmt.Errorf("%q: title holds an em dash", problem.slug))
	}

	seen := map[string]bool{}

	for _, extension := range problem.extensions {
		switch {
		case standardMembers[extension.name]:
			defects = append(defects, fmt.Errorf("%q: extension %q shadows a standard member", problem.slug, extension.name))
		case seen[extension.name]:
			defects = append(defects, fmt.Errorf("%q: extension %q is declared twice", problem.slug, extension.name))
		}

		seen[extension.name] = true
	}

	return defects
}

// All returns every problem sorted by slug.
func (c *Catalog) All() []*Problem { return slices.Clone(c.problems) }

// Lookup returns the problem with slug.
func (c *Catalog) Lookup(slug string) (*Problem, bool) {
	problem, ok := c.bySlug[slug]

	return problem, ok
}
