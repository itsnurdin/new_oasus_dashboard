package apperror

import (
	"errors"
	"log/slog"
	"runtime"
	"slices"
	"strconv"
	"strings"
)

// Error is one occurrence of a Problem: a user-facing detail, optional violations and extensions, and a cause that is logged but never sent.
type Error struct {
	problem    *Problem
	detail     string
	violations []Violation
	extensions []ExtensionValue
	origin     string
	err        error
}

// originDepth is how many frames separate runtime.Caller in newOccurrence from the code that called a constructor.
const originDepth = 3

func newOccurrence(problem *Problem, detail string, options []Option) *Error {
	built := &Error{problem: problem, detail: detail}
	for _, option := range options {
		option(built)
	}

	if problem.kind.isServerFault() {
		built.origin = callerOrigin(originDepth)
	}

	return built
}

func callerOrigin(skip int) string {
	_, file, line, ok := runtime.Caller(skip)
	if !ok {
		return ""
	}

	if _, relative, found := strings.Cut(file, "/internal/"); found {
		file = "internal/" + relative
	}

	return file + ":" + strconv.Itoa(line)
}

// Problem returns the problem type e is an occurrence of.
func (e *Error) Problem() *Problem { return e.problem }

// Kind returns the Kind of e's problem.
func (e *Error) Kind() Kind { return e.problem.kind }

// Detail returns the user-facing sentence describing this occurrence.
func (e *Error) Detail() string { return e.detail }

// Violations returns a copy of the per-input violations.
func (e *Error) Violations() []Violation { return slices.Clone(e.violations) }

// Extensions returns a copy of the extension members set on e.
func (e *Error) Extensions() []ExtensionValue { return slices.Clone(e.extensions) }

// Origin returns the file:line that built a server-fault occurrence, or "" for a client fault.
func (e *Error) Origin() string { return e.origin }

// Unwrap returns the cause.
func (e *Error) Unwrap() error { return e.err }

// Error returns the slug and detail, then the cause when there is one.
func (e *Error) Error() string {
	message := e.problem.slug + ": " + e.detail
	if e.err == nil {
		return message
	}

	return message + ": " + e.err.Error()
}

// LogValue renders e as one structured slog group.
func (e *Error) LogValue() slog.Value {
	attrs := []slog.Attr{
		slog.String("kind", e.problem.kind.String()),
		slog.String("type", e.problem.slug),
		slog.String("detail", e.detail),
	}

	if len(e.violations) > 0 {
		attrs = append(attrs, slog.Int("violations", len(e.violations)))
	}

	if e.err != nil {
		attrs = append(attrs, slog.String("cause", e.err.Error()))
	}

	if e.origin != "" {
		attrs = append(attrs, slog.String("origin", e.origin))
	}

	return slog.GroupValue(attrs...)
}

// KindOf returns the Kind of the first *Error in err's chain, or KindInternal when there is none.
func KindOf(err error) Kind {
	if occurrence, ok := errors.AsType[*Error](err); ok {
		return occurrence.problem.kind
	}

	return KindInternal
}
