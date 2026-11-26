package response

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestPythonFloatMatchesRepr(t *testing.T) {
	t.Parallel()

	tests := []struct {
		value float64
		want  string
	}{
		{12, "12.0"},
		{-3, "-3.0"},
		{0, "0.0"},
		{1.5, "1.5"},
		{0.1, "0.1"},
		{8.1, "8.1"},
		{1e16, "1e+16"},
		{1.5e-5, "1.5e-05"},
		{0.0001, "0.0001"},
		{123456789.25, "123456789.25"},
	}

	for _, test := range tests {
		assert.Equal(t, test.want, PythonFloat(test.value), "value %v", test.value)
	}
}

func TestFloatMarshalsAsPythonAndNullStaysNull(t *testing.T) {
	t.Parallel()

	twelve := 12.0
	body, err := Marshal(struct {
		A *Float `json:"a"`
		B *Float `json:"b"`
	}{A: FloatPtr(&twelve)})
	require.NoError(t, err)
	assert.JSONEq(t, `{"a":12.0,"b":null}`, string(body))
	assert.Equal(t, `{"a":12.0,"b":null}`, string(body))
}

func TestISOTimeMatchesPythonIsoformat(t *testing.T) {
	t.Parallel()

	whole := time.Date(2026, 9, 8, 2, 55, 0, 0, time.UTC)
	micro := time.Date(2026, 11, 21, 21, 45, 0, 12000, time.FixedZone("x", 7*3600))

	assert.Equal(t, "2026-09-08T02:55:00+00:00", ISOTime(whole))
	assert.Equal(t, "2026-11-21T14:45:00.000012+00:00", ISOTime(micro))
	assert.Equal(t, "2026-09-08", ISODate(whole))
	assert.Equal(t, "02:55:00", ClockTime(whole))
	assert.Equal(t, "2026-09-08T02:55:00", ISONaive(whole))
	assert.Nil(t, ISOTimePtr(nil))
}

func TestObjectKeepsKeyOrderAndDoesNotEscapeHTML(t *testing.T) {
	t.Parallel()

	body, err := Marshal(Object{{Key: "time", Value: "a<b"}, {Key: "aqnum", Value: Float(2)}, {Key: "mr", Value: nil}})
	require.NoError(t, err)
	assert.Equal(t, `{"time":"a<b","aqnum":2.0,"mr":null}`, string(body))
}

func TestV1WritesCompactJSONWithoutNewline(t *testing.T) {
	t.Parallel()

	gin.SetMode(gin.TestMode)

	recorder := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(recorder)
	c.Request = httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/", nil)

	V1(c, map[string]any{"glossary": []string{"pass RTQ - {nonP-0SP.RTQ-3or3}", "x->y & z"}})

	assert.Equal(t, http.StatusOK, recorder.Code)
	assert.Equal(t, ContentTypeJSON, recorder.Header().Get("Content-Type"))
	assert.Equal(t, `{"glossary":["pass RTQ - {nonP-0SP.RTQ-3or3}","x->y & z"]}`, recorder.Body.String())
}
