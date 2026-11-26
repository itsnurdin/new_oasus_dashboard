package apperror

import (
	"errors"
	"slices"
)

// TypeBase is the fixed URI prefix every problem slug is appended to, the same in every environment.
const TypeBase = "https://github.com/itsnurdin/new_oasus_dashboard/problems/"

// Problem is an immutable problem type: its slug, fixed title, Kind and declared extension members.
type Problem struct {
	slug       string
	title      string
	kind       Kind
	extensions []ExtensionSpec
}

// DefineProblem declares a problem type; NewCatalog validates it when wiring assembles the catalog.
func DefineProblem(kind Kind, slug, title string, extensions ...ExtensionSpec) *Problem {
	return &Problem{slug: slug, title: title, kind: kind, extensions: slices.Clone(extensions)}
}

// Slug returns the kebab-case identity of p.
func (p *Problem) Slug() string { return p.slug }

// Title returns the fixed user-facing title of p.
func (p *Problem) Title() string { return p.title }

// Kind returns the Kind of p.
func (p *Problem) Kind() Kind { return p.kind }

// TypeURI returns the absolute RFC 9457 type URI of p.
func (p *Problem) TypeURI() string { return TypeBase + p.slug }

// Extensions returns a copy of the extension members p declares.
func (p *Problem) Extensions() []ExtensionSpec { return slices.Clone(p.extensions) }

// New builds one occurrence of p with a user-facing detail sentence.
func (p *Problem) New(detail string, options ...Option) *Error {
	return newOccurrence(p, detail, options)
}

// Matches reports whether the first *Error in err's chain is an occurrence of p.
func (p *Problem) Matches(err error) bool {
	occurrence, ok := errors.AsType[*Error](err)

	return ok && occurrence.problem == p
}
