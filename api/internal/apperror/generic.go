package apperror

const (
	detailInternal = "Try again. If it keeps happening, contact support with the reference."
	detailTimeout  = "Try again in a moment. If it keeps happening, contact support with the reference."
)

// The generic problems, one per Kind, that the per-kind constructors build.
var (
	ProblemInternal             = DefineProblem(KindInternal, "internal-error", "Something went wrong")
	ProblemMalformedRequest     = DefineProblem(KindMalformedRequest, "malformed-request", "The request could not be read")
	ProblemUnauthorized         = DefineProblem(KindUnauthorized, "unauthorized", "Sign in to continue")
	ProblemForbidden            = DefineProblem(KindForbidden, "forbidden", "You do not have access to this")
	ProblemNotFound             = DefineProblem(KindNotFound, "not-found", "The resource was not found")
	ProblemMethodNotAllowed     = DefineProblem(KindMethodNotAllowed, "method-not-allowed", "This action is not supported here")
	ProblemConflict             = DefineProblem(KindConflict, "conflict", "The change conflicts with existing data")
	ProblemVersionConflict      = DefineProblem(KindVersionConflict, "version-conflict", "This record was changed by someone else")
	ProblemPayloadTooLarge      = DefineProblem(KindPayloadTooLarge, "payload-too-large", "The request is too large")
	ProblemValidation           = DefineProblem(KindValidation, "validation-error", "The request has invalid values")
	ProblemPreconditionRequired = DefineProblem(KindPreconditionRequired, "precondition-required", "The record version is missing")
	ProblemRateLimited          = DefineProblem(KindRateLimited, "rate-limited", "Too many requests")
	ProblemBadGateway           = DefineProblem(KindBadGateway, "bad-gateway", "The upstream service gave an invalid answer")
	ProblemUnavailable          = DefineProblem(KindUnavailable, "unavailable", "The service is unavailable right now")
	ProblemTimeout              = DefineProblem(KindTimeout, "timeout", "The request took too long")
)

// Problems returns the generic problems; NewCatalog always includes them.
func Problems() []*Problem {
	return []*Problem{
		ProblemInternal, ProblemMalformedRequest, ProblemUnauthorized, ProblemForbidden, ProblemNotFound,
		ProblemMethodNotAllowed, ProblemConflict, ProblemVersionConflict, ProblemPayloadTooLarge, ProblemValidation,
		ProblemPreconditionRequired, ProblemRateLimited, ProblemBadGateway, ProblemUnavailable, ProblemTimeout,
	}
}

// MalformedRequest reports input that could not be converted to its declared type (400).
func MalformedRequest(detail string, violations ...Violation) *Error {
	return newOccurrence(ProblemMalformedRequest, detail, []Option{WithViolations(violations...)})
}

// Validation reports input that converted but breaks a rule (422).
func Validation(detail string, violations ...Violation) *Error {
	return newOccurrence(ProblemValidation, detail, []Option{WithViolations(violations...)})
}

// Unauthorized reports missing or invalid credentials (401).
func Unauthorized(detail string) *Error { return newOccurrence(ProblemUnauthorized, detail, nil) }

// Forbidden reports an authenticated actor not permitted to act (403).
func Forbidden(detail string) *Error { return newOccurrence(ProblemForbidden, detail, nil) }

// NotFound reports a resource that does not exist (404).
func NotFound(detail string) *Error { return newOccurrence(ProblemNotFound, detail, nil) }

// MethodNotAllowed reports a path that exists but does not serve this method (405).
func MethodNotAllowed(detail string) *Error {
	return newOccurrence(ProblemMethodNotAllowed, detail, nil)
}

// Conflict reports a clash with existing state (409), optionally naming the inputs involved.
func Conflict(detail string, violations ...Violation) *Error {
	return newOccurrence(ProblemConflict, detail, []Option{WithViolations(violations...)})
}

// VersionConflict reports a conditional write whose If-Match is stale (412).
func VersionConflict(detail string) *Error { return newOccurrence(ProblemVersionConflict, detail, nil) }

// PayloadTooLarge reports a request body above the accepted limit (413).
func PayloadTooLarge(detail string) *Error { return newOccurrence(ProblemPayloadTooLarge, detail, nil) }

// PreconditionRequired reports a conditional write sent without If-Match (428).
func PreconditionRequired(detail string) *Error {
	return newOccurrence(ProblemPreconditionRequired, detail, nil)
}

// TooManyRequests reports a caller over its rate limit (429).
func TooManyRequests(detail string) *Error { return newOccurrence(ProblemRateLimited, detail, nil) }

// Internal wraps an unexpected failure with the generic detail (500).
func Internal(cause error) *Error {
	return newOccurrence(ProblemInternal, detailInternal, []Option{WithCause(cause)})
}

// BadGateway reports an upstream service that answered with an invalid or failed response, or refused the connection (502).
func BadGateway(detail string, cause error) *Error {
	return newOccurrence(ProblemBadGateway, detail, []Option{WithCause(cause)})
}

// Unavailable reports a dependency that cannot be used right now (503).
func Unavailable(detail string, cause error) *Error {
	return newOccurrence(ProblemUnavailable, detail, []Option{WithCause(cause)})
}

// GatewayTimeout reports an upstream read that missed its deadline, with the generic detail (504).
func GatewayTimeout(cause error) *Error {
	return newOccurrence(ProblemTimeout, detailTimeout, []Option{WithCause(cause)})
}
