// Package apperror defines the application error every OASUS layer returns: a problem occurrence with a Kind that transport maps to a status (ERR-01).
package apperror

// Kind classifies a failure; transport maps each Kind to one HTTP status.
type Kind uint8

// The kinds, ordered so the zero value is KindInternal.
const (
	KindInternal Kind = iota
	KindMalformedRequest
	KindUnauthorized
	KindForbidden
	KindNotFound
	KindMethodNotAllowed
	KindConflict
	KindVersionConflict
	KindPayloadTooLarge
	KindValidation
	KindPreconditionRequired
	KindRateLimited
	KindBadGateway
	KindUnavailable
	KindTimeout
)

var kindNames = [...]string{
	KindInternal:             "internal_error",
	KindMalformedRequest:     "malformed_request",
	KindUnauthorized:         "unauthorized",
	KindForbidden:            "forbidden",
	KindNotFound:             "not_found",
	KindMethodNotAllowed:     "method_not_allowed",
	KindConflict:             "conflict",
	KindVersionConflict:      "version_conflict",
	KindPayloadTooLarge:      "payload_too_large",
	KindValidation:           "validation_error",
	KindPreconditionRequired: "precondition_required",
	KindRateLimited:          "rate_limited",
	KindBadGateway:           "bad_gateway",
	KindUnavailable:          "unavailable",
	KindTimeout:              "timeout",
}

// String returns the snake_case name logs and the catalog use for k.
func (k Kind) String() string {
	if int(k) < len(kindNames) {
		return kindNames[k]
	}

	return "unknown"
}

// Kinds returns every Kind in declaration order.
func Kinds() []Kind {
	kinds := make([]Kind, len(kindNames))
	for index := range kindNames {
		kinds[index] = Kind(index)
	}

	return kinds
}

// isServerFault reports whether k is answered with a 5xx, so its occurrences record their origin.
func (k Kind) isServerFault() bool {
	return k == KindInternal || k == KindBadGateway || k == KindUnavailable || k == KindTimeout
}
