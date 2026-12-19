package handler

import (
	"context"
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pairs/candles/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

type stubService struct {
	series  model.Series
	err     error
	request service.Request
}

func (s *stubService) Candles(_ context.Context, request service.Request) (model.Series, error) {
	s.request = request

	return s.series, s.err
}

func router(t *testing.T, stub *stubService) *gin.Engine {
	t.Helper()

	engine, group := handlertest.NewRouterV2(t)
	New(stub).RegisterRoutes(group)

	return engine
}

func day(value string) time.Time {
	parsed, err := time.Parse(time.DateOnly, value)
	if err != nil {
		panic(err)
	}

	return parsed
}

func TestCandlesWritesTheV2Body(t *testing.T) {
	t.Parallel()

	stub := &stubService{series: model.Series{
		Chart: "peth", TF: 15, From: day("2026-09-08"), To: day("2026-09-08"),
		Candles: []model.Candle{
			{Time: "2026-09-07 17:00:00", Open: 1000, High: 1002.5, Low: 999, Close: 1001, Volume: new(120.5), Spread: new(260)},
			{Time: "2026-09-07 17:15:00", Open: 1001, High: 1003, Low: 1000.5, Close: 1002, Volume: nil},
		},
		First: new("2026-08-31 17:00:00"), Last: new("2026-09-30 16:59:00"),
	}}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&tf=15")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, "application/json", result.ContentType)
	assert.Equal(t, service.Request{Chart: "peth", From: "2026-09-08", To: "2026-09-08", TF: new(15)}, stub.request)
	assert.Equal(t, `{"data":[{"time":"2026-09-07 17:00:00","open":1000,"high":1002.5,"low":999,"close":1001,"volume":120.5,"spread":260},`+
		`{"time":"2026-09-07 17:15:00","open":1001,"high":1003,"low":1000.5,"close":1002,"volume":null,"spread":null}],`+
		`"meta":{"chart":"peth","tf":15,"from":"2026-09-08","to":"2026-09-08","total":2,`+
		`"first":"2026-08-31 17:00:00","last":"2026-09-30 16:59:00"}}`, string(result.Body))
}

func TestCandlesWithoutTfLeavesTheDefaultToTheService(t *testing.T) {
	t.Parallel()

	stub := &stubService{series: model.Series{Chart: "fxbtc", TF: 15, From: day("2026-09-08"), To: day("2026-09-08")}}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/fxbtc/candles?from=2026-09-08&to=2026-09-08")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Nil(t, stub.request.TF)
}

func TestAnEmptyWindowIs200WithAnEmptyArray(t *testing.T) {
	t.Parallel()

	stub := &stubService{series: model.Series{Chart: "aeth", TF: 60, From: day("2026-10-05"), To: day("2026-10-05")}}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/aeth/candles?from=2026-10-05&to=2026-10-05&tf=60")

	require.Equal(t, http.StatusOK, result.Status)
	assert.JSONEq(t, `{"data":[],"meta":{"chart":"aeth","tf":60,"from":"2026-10-05","to":"2026-10-05","total":0,`+
		`"first":null,"last":null}}`, string(result.Body))
}

func TestAnUnknownChartIs404(t *testing.T) {
	t.Parallel()

	stub := &stubService{err: apperror.NotFound("No chart has this id.")}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/ethusd/candles?from=2026-09-08&to=2026-09-08")

	assert.Equal(t, http.StatusNotFound, result.Status)
	assert.Equal(t, "not-found", handlertest.DecodeProblem(t, result).Slug())
}

func TestABadWindowFromTheServiceIs422NamingTheParameter(t *testing.T) {
	t.Parallel()

	stub := &stubService{err: apperror.Validation("bad", apperror.Param("to", "to minus from is at most 30 days"))}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-01&to=2026-10-02")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)

	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, "validation-error", problem.Slug())
	assert.True(t, problem.HasParameter("to"))
}

func TestAMissingFromOrToIs422NamingTheParameter(t *testing.T) {
	t.Parallel()

	stub := &stubService{}
	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?to=2026-09-08")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
	assert.True(t, handlertest.DecodeProblem(t, result).HasParameter("from"))

	result = handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-08")
	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
	assert.True(t, handlertest.DecodeProblem(t, result).HasParameter("to"))
}

func TestATfThatIsNotANumberIs400(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&tf=fast")

	assert.Equal(t, http.StatusBadRequest, result.Status)
	handlertest.DecodeProblem(t, result)
}

func TestAMissingFeedIs503WithoutTheCause(t *testing.T) {
	t.Parallel()

	stub := &stubService{err: apperror.Unavailable("price feed not loaded", errors.New("relation does not exist"))}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08")

	assert.Equal(t, http.StatusServiceUnavailable, result.Status)

	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, "unavailable", problem.Slug())
	assert.Equal(t, "price feed not loaded", problem.Detail)
	assert.NotContains(t, string(result.Body), "relation")
}

func TestAnUnexpectedFailureIs500WithoutTheCause(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{err: errors.New("secret detail")}),
		"/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08")

	assert.Equal(t, http.StatusInternalServerError, result.Status)
	assert.NotContains(t, string(result.Body), "secret detail")
}

func TestADeadlineIs504(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{err: context.DeadlineExceeded}),
		"/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08")

	assert.Equal(t, http.StatusGatewayTimeout, result.Status)
}

func TestCandlesPassesTheZoneThroughAndNamesItInMetaOnlyWhenNotDefault(t *testing.T) {
	t.Parallel()

	stub := &stubService{series: model.Series{
		Chart: "peth", TF: 15, Zone: "Zone 2", From: day("2026-09-08"), To: day("2026-09-08"),
		Candles: []model.Candle{{Time: "2026-09-07 23:00:00", Open: 1, High: 2, Low: 1, Close: 2}},
	}}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&zone=Zone%202")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, service.Request{Chart: "peth", From: "2026-09-08", To: "2026-09-08", Zone: new("Zone 2")}, stub.request)
	assert.Contains(t, string(result.Body), `"meta":{"chart":"peth","tf":15,"from":"2026-09-08","to":"2026-09-08","total":1,"first":null,"last":null,"zone":"Zone 2"}`)
}

func TestCandlesOfZone1CarriesNoZoneInMeta(t *testing.T) {
	t.Parallel()

	stub := &stubService{series: model.Series{Chart: "peth", TF: 15, From: day("2026-09-08"), To: day("2026-09-08")}}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&zone=Zone%201")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, service.Request{Chart: "peth", From: "2026-09-08", To: "2026-09-08", Zone: new("Zone 1")}, stub.request)
	assert.NotContains(t, string(result.Body), "zone")
}

func TestAnUnconfiguredZoneFromTheServiceIs422NamingZone(t *testing.T) {
	t.Parallel()

	stub := &stubService{err: apperror.Validation("zone has no configured clock", apperror.Param("zone", "zone must be a configured zone"))}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&zone=Zone%203")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
	assert.True(t, handlertest.DecodeProblem(t, result).HasParameter("zone"))
}

func TestAZoneLongerThan200CharactersIsRejectedBeforeTheService(t *testing.T) {
	t.Parallel()

	stub := &stubService{}
	long := make([]byte, 201)
	for i := range long {
		long[i] = 'z'
	}

	result := handlertest.Get(t, router(t, stub), "/api/v2/pairs/peth/candles?from=2026-09-08&to=2026-09-08&zone="+string(long))

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
	assert.True(t, handlertest.DecodeProblem(t, result).HasParameter("zone"))
}
