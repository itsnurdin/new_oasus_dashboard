package apperror

import "slices"

// Option configures an Error while Problem.New builds it.
type Option func(*Error)

// WithCause records the error behind an occurrence; it is logged and never sent to a client.
func WithCause(cause error) Option {
	return func(built *Error) { built.err = cause }
}

// WithViolations attaches per-input violations to an occurrence.
func WithViolations(violations ...Violation) Option {
	return func(built *Error) { built.violations = append(built.violations, slices.Clone(violations)...) }
}
