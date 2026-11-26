package response

import (
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

// ContentTypeProblem is the media type of every error body (RFC 9457).
const ContentTypeProblem = "application/problem+json"

const instancePrefix = "urn:uuid:"

var statusByKind = map[apperror.Kind]int{
	apperror.KindMalformedRequest:     http.StatusBadRequest,
	apperror.KindUnauthorized:         http.StatusUnauthorized,
	apperror.KindForbidden:            http.StatusForbidden,
	apperror.KindNotFound:             http.StatusNotFound,
	apperror.KindMethodNotAllowed:     http.StatusMethodNotAllowed,
	apperror.KindConflict:             http.StatusConflict,
	apperror.KindVersionConflict:      http.StatusPreconditionFailed,
	apperror.KindPayloadTooLarge:      http.StatusRequestEntityTooLarge,
	apperror.KindValidation:           http.StatusUnprocessableEntity,
	apperror.KindPreconditionRequired: http.StatusPreconditionRequired,
	apperror.KindRateLimited:          http.StatusTooManyRequests,
	apperror.KindBadGateway:           http.StatusBadGateway,
	apperror.KindUnavailable:          http.StatusServiceUnavailable,
	apperror.KindTimeout:              http.StatusGatewayTimeout,
	apperror.KindInternal:             http.StatusInternalServerError,
}

// StatusOf maps a Kind to the HTTP status its problems are served with; an unknown Kind is 500.
func StatusOf(kind apperror.Kind) int {
	if status, ok := statusByKind[kind]; ok {
		return status
	}

	return http.StatusInternalServerError
}

// Problem is the RFC 9457 body of every error response; declared extensions are flattened beside the standard members.
type Problem struct {
	Type       string             `json:"type"`
	Title      string             `json:"title"`
	Status     int                `json:"status"`
	Detail     string             `json:"detail"`
	Instance   string             `json:"instance,omitempty"`
	Errors     []ProblemViolation `json:"errors,omitempty"`
	extensions map[string]any
}

// ProblemViolation is one item of a problem's errors array: a detail and exactly one locator.
type ProblemViolation struct {
	Pointer   string `json:"pointer,omitempty"`
	Parameter string `json:"parameter,omitempty"`
	Header    string `json:"header,omitempty"`
	Detail    string `json:"detail"`
}

// DefName names the OpenAPI schema Problem.
func (Problem) DefName() string { return "Problem" }

// MarshalJSON writes the standard members and then the declared extensions at the top level.
func (p Problem) MarshalJSON() ([]byte, error) {
	type standard Problem

	encoded, err := json.Marshal(standard(p))
	if err != nil || len(p.extensions) == 0 {
		return encoded, err
	}

	members := map[string]json.RawMessage{}
	if err := json.Unmarshal(encoded, &members); err != nil {
		return nil, err
	}

	for name, value := range p.extensions {
		raw, err := json.Marshal(value)
		if err != nil {
			return nil, err
		}

		members[name] = raw
	}

	return json.Marshal(members)
}

// NewProblem builds the body for appErr; requestID becomes the urn:uuid instance when present.
func NewProblem(appErr *apperror.Error, requestID string) Problem {
	problem := appErr.Problem()

	body := Problem{
		Type:   problem.TypeURI(),
		Title:  problem.Title(),
		Status: StatusOf(problem.Kind()),
		Detail: appErr.Detail(),
	}

	if requestID != "" {
		body.Instance = instancePrefix + requestID
	}

	for _, violation := range appErr.Violations() {
		body.Errors = append(body.Errors, toProblemViolation(violation))
	}

	declared := map[string]bool{}
	for _, spec := range problem.Extensions() {
		declared[spec.Name()] = true
	}

	for _, extension := range appErr.Extensions() {
		if !declared[extension.Name()] {
			continue
		}

		if body.extensions == nil {
			body.extensions = map[string]any{}
		}

		body.extensions[extension.Name()] = extension.Value()
	}

	return body
}

func toProblemViolation(violation apperror.Violation) ProblemViolation {
	item := ProblemViolation{Detail: violation.Detail()}

	switch member, name := violation.Locator(); member {
	case "pointer":
		item.Pointer = name
	case "parameter":
		item.Parameter = name
	default:
		item.Header = name
	}

	return item
}

// WriteProblem renders appErr as application/problem+json; the error and recovery middleware are its only callers.
func WriteProblem(c *gin.Context, appErr *apperror.Error, requestID string) {
	body := NewProblem(appErr, requestID)

	encoded, err := json.Marshal(body)
	if err != nil {
		body = NewProblem(apperror.Internal(err), requestID)
		encoded, _ = json.Marshal(body)
	}

	c.Data(body.Status, ContentTypeProblem, encoded)
}
