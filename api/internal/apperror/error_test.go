package apperror

import (
	"errors"
	"fmt"
	"log/slog"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestConstructorsUseTheirGenericProblem(t *testing.T) {
	t.Parallel()

	cause := errors.New("db down")

	tests := []struct {
		name    string
		err     *Error
		problem *Problem
	}{
		{"when malformed request is built, returns malformed-request", MalformedRequest("Bad body."), ProblemMalformedRequest},
		{"when validation is built, returns validation-error", Validation("Bad values."), ProblemValidation},
		{"when unauthorized is built, returns unauthorized", Unauthorized("Sign in."), ProblemUnauthorized},
		{"when forbidden is built, returns forbidden", Forbidden("No access."), ProblemForbidden},
		{"when not found is built, returns not-found", NotFound("Missing."), ProblemNotFound},
		{"when method not allowed is built, returns method-not-allowed", MethodNotAllowed("Wrong verb."), ProblemMethodNotAllowed},
		{"when conflict is built, returns conflict", Conflict("Taken."), ProblemConflict},
		{"when version conflict is built, returns version-conflict", VersionConflict("Stale."), ProblemVersionConflict},
		{"when payload too large is built, returns payload-too-large", PayloadTooLarge("Too big."), ProblemPayloadTooLarge},
		{"when precondition required is built, returns precondition-required", PreconditionRequired("Send If-Match."), ProblemPreconditionRequired},
		{"when too many requests is built, returns rate-limited", TooManyRequests("Slow down."), ProblemRateLimited},
		{"when internal is built, returns internal-error", Internal(cause), ProblemInternal},
		{"when bad gateway is built, returns bad-gateway", BadGateway("The upstream answer was invalid.", cause), ProblemBadGateway},
		{"when unavailable is built, returns unavailable", Unavailable("Down.", cause), ProblemUnavailable},
		{"when gateway timeout is built, returns timeout", GatewayTimeout(cause), ProblemTimeout},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Same(t, testCase.problem, testCase.err.Problem())
		})
	}
}

func TestServerFaultConstructorsFixTheirDetailAndRecordTheCaller(t *testing.T) {
	t.Parallel()

	cause := errors.New("pq: relation \"sst\" does not exist")

	tests := []struct {
		name       string
		err        *Error
		wantDetail string
	}{
		{"when internal wraps a cause, returns the generic detail", Internal(cause), detailInternal},
		{"when gateway timeout wraps a cause, returns the generic detail", GatewayTimeout(cause), detailTimeout},
		{"when unavailable wraps a cause, returns the caller's detail", Unavailable("ClickHouse is unreachable.", cause), "ClickHouse is unreachable."},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, testCase.wantDetail, testCase.err.Detail())
			assert.NotContains(t, testCase.err.Detail(), "pq:")
			assert.Contains(t, testCase.err.Origin(), "apperror/error_test.go:")
			assert.ErrorIs(t, testCase.err, cause)
		})
	}
}

func TestClientFaultConstructorsRecordNoOrigin(t *testing.T) {
	t.Parallel()

	assert.Empty(t, NotFound("Missing.").Origin())
	assert.Empty(t, Validation("Bad values.").Origin())
}

func TestErrorString(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		err  *Error
		want string
	}{
		{"when there is no cause, returns slug and detail", NotFound("The chart was not found."), "not-found: The chart was not found."},
		{"when there is a cause, appends it", Unavailable("Down.", errors.New("refused")), "unavailable: Down.: refused"},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, testCase.want, testCase.err.Error())
		})
	}
}

func TestKindOf(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		err  error
		want Kind
	}{
		{"when the error is not found, returns KindNotFound", NotFound("Missing."), KindNotFound},
		{"when the error is wrapped, returns the wrapped kind", fmt.Errorf("loading: %w", Conflict("Taken.")), KindConflict},
		{"when the error joins two apperrors, returns the first", errors.Join(Forbidden("No."), NotFound("Missing.")), KindForbidden},
		{"when the error is plain, returns KindInternal", errors.New("boom"), KindInternal},
		{"when the error is nil, returns KindInternal", nil, KindInternal},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, testCase.want, KindOf(testCase.err))
		})
	}
}

func TestViolationsReturnsACopy(t *testing.T) {
	t.Parallel()

	built := Validation("Fix the fields.", Body("#/name", "is required"))

	violations := built.Violations()
	violations[0] = Param("page", "changed")

	member, name := built.Violations()[0].Locator()
	assert.Equal(t, "pointer", member)
	assert.Equal(t, "#/name", name)
}

func TestLogValue(t *testing.T) {
	t.Parallel()

	built := Unavailable("Down.", errors.New("refused"))

	value := built.LogValue()
	require.Equal(t, slog.KindGroup, value.Kind())

	attrs := map[string]string{}
	for _, attr := range value.Group() {
		attrs[attr.Key] = attr.Value.String()
	}

	assert.Equal(t, "unavailable", attrs["kind"])
	assert.Equal(t, "unavailable", attrs["type"])
	assert.Equal(t, "Down.", attrs["detail"])
	assert.Equal(t, "refused", attrs["cause"])
	assert.Contains(t, attrs["origin"], "error_test.go:")
}
