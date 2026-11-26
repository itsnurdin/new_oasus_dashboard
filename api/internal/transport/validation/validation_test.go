package validation

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

func init() { gin.SetMode(gin.TestMode) }

type sample struct {
	Zone  string  `query:"zone" binding:"max=5"`
	From  *string `query:"date_from"`
	Limit *int    `query:"limit" binding:"omitempty,min=1,max=5000"`
}

func bind(t *testing.T, target string) (sample, error) {
	t.Helper()

	require.NoError(t, Register())

	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequestWithContext(t.Context(), http.MethodGet, target, nil)

	return Query[sample](c)
}

func TestQueryBindsWithoutTrimming(t *testing.T) {
	t.Parallel()

	query, err := bind(t, "/?zone=%20Z1&date_from=2026-09-01&limit=20")
	require.NoError(t, err)

	assert.Equal(t, " Z1", query.Zone, "v1 parity: values are not trimmed")
	require.NotNil(t, query.From)
	assert.Equal(t, "2026-09-01", *query.From)
	require.NotNil(t, query.Limit)
	assert.Equal(t, 20, *query.Limit)
}

func TestQueryKeepsAnAbsentOptionalNil(t *testing.T) {
	t.Parallel()

	query, err := bind(t, "/")
	require.NoError(t, err)
	assert.Nil(t, query.From)
	assert.Nil(t, query.Limit)
}

func TestQueryRejects(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name   string
		target string
		kind   apperror.Kind
		param  string
	}{
		{"when limit is not a number, answers malformed", "/?limit=abc", apperror.KindMalformedRequest, ""},
		{"when limit is zero, names limit", "/?limit=0", apperror.KindValidation, "limit"},
		{"when limit is too large, names limit", "/?limit=5001", apperror.KindValidation, "limit"},
		{"when zone is too long, names zone", "/?zone=abcdefgh", apperror.KindValidation, "zone"},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			_, err := bind(t, test.target)
			require.Error(t, err)
			assert.Equal(t, test.kind, apperror.KindOf(err))

			if test.param != "" {
				appErr, ok := errors.AsType[*apperror.Error](err)
				require.True(t, ok)
				member, name := appErr.Violations()[0].Locator()
				assert.Equal(t, "parameter", member)
				assert.Equal(t, test.param, name)
			}
		})
	}
}
