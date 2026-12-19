package handler

import (
	"context"
	"errors"
	"net/http"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

type stubService struct {
	limits    []int
	spans     []model.Range
	lives     []model.Live
	live      model.Live
	liveCalls int
	err       error
	rowsErr   error
	// zoneRowsZones records the zone of every ZoneRows call.
	zoneRowsZones []string
}

func (s *stubService) Live(context.Context) (model.Live, error) {
	s.liveCalls++

	return s.live, nil
}

func (s *stubService) Columns(context.Context) ([]string, error) {
	return []string{"time", "MR"}, s.err
}

func (s *stubService) Rows(
	_ context.Context, chart model.Chart, span model.Range, limit int, columns []string, live model.Live,
) ([]model.Row, error) {
	s.limits = append(s.limits, limit)
	s.spans = append(s.spans, span)
	s.lives = append(s.lives, live)

	if s.rowsErr != nil {
		return nil, s.rowsErr
	}

	if chart != model.PETH {
		return []model.Row{}, nil
	}

	return []model.Row{{Columns: columns, Values: []string{"2026-09-01 17:05:00", "1"}}}, nil
}

func (s *stubService) ZoneRows(
	_ context.Context, zone string, chart model.Chart, span model.Range, limit int, columns []string,
) ([]model.Row, error) {
	s.zoneRowsZones = append(s.zoneRowsZones, zone)
	s.limits = append(s.limits, limit)
	s.spans = append(s.spans, span)

	if s.rowsErr != nil {
		return nil, s.rowsErr
	}

	if chart != model.PETH {
		return []model.Row{}, nil
	}

	return []model.Row{{Columns: columns, Values: []string{"2026-09-07 23:05:00", "2"}}}, nil
}

func router(t *testing.T, stub *stubService) *gin.Engine {
	t.Helper()

	engine, group := handlertest.NewRouter(t)
	New(stub).RegisterRoutes(group)

	return engine
}

func TestAllWritesTheChartsInV1Order(t *testing.T) {
	t.Parallel()

	stub := &stubService{}
	result := handlertest.Get(t, router(t, stub), "/api/v1/pipeline/all?date_from=2026-09-01&date_to=2026-09-30&limit=5000")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"data":{"aeth":[],"abtc":[],"peth":[{"time":"2026-09-01 17:05:00","MR":"1"}],"pbtc":[],"fxeth":[],"fxbtc":[]},`+
		`"pairs":["aeth","abtc","peth","pbtc","fxeth","fxbtc"],"columns":["time","MR"],"date_from":"2026-09-01",`+
		`"date_to":"2026-09-30","total":1}`, string(result.Body))
	assert.Equal(t, []int{5000, 5000, 5000, 5000, 5000, 5000}, stub.limits)
}

func TestAllDefaultsAndEchoesAbsentDatesAsNull(t *testing.T) {
	t.Parallel()

	stub := &stubService{}
	result := handlertest.Get(t, router(t, stub), "/api/v1/pipeline/all")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Contains(t, string(result.Body), `"date_from":null,"date_to":null`)
	assert.Equal(t, 500, stub.limits[0])
	assert.Nil(t, stub.spans[0].From)
}

func TestChartWritesOneChart(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v1/pipeline/peth?date_from=")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"pair":"peth","data":[{"time":"2026-09-01 17:05:00","MR":"1"}],"columns":["time","MR"],`+
		`"date_from":"","date_to":null,"count":1}`, string(result.Body))
}

func TestPipelineRejects(t *testing.T) {
	t.Parallel()

	tests := []struct {
		target string
		status int
	}{
		{"/api/v1/pipeline/not-a-chart", http.StatusNotFound},
		{"/api/v1/pipeline/all?limit=0", http.StatusUnprocessableEntity},
		{"/api/v1/pipeline/peth?limit=5001", http.StatusUnprocessableEntity},
	}

	for _, test := range tests {
		result := handlertest.Get(t, router(t, &stubService{}), test.target)
		assert.Equal(t, test.status, result.Status, test.target)
		handlertest.DecodeProblem(t, result)
	}
}

func TestAFileErrorIs500WithoutDetail(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{err: errors.New("open /data/rows: permission denied")}), "/api/v1/pipeline/all")

	assert.Equal(t, http.StatusInternalServerError, result.Status)
	assert.NotContains(t, string(result.Body), "/data/rows")
}

func TestTheLiveSwitchIsReadOncePerRequestAndReachesEveryChart(t *testing.T) {
	t.Parallel()

	live := model.Live{Enabled: true, HorizonTD: "2026-11-30"}

	stub := &stubService{live: live}
	result := handlertest.Get(t, router(t, stub), "/api/v1/pipeline/all")
	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, 1, stub.liveCalls)
	assert.Equal(t, []model.Live{live, live, live, live, live, live}, stub.lives)

	one := &stubService{live: live}
	result = handlertest.Get(t, router(t, one), "/api/v1/pipeline/pbtc")
	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, 1, one.liveCalls)
	assert.Equal(t, []model.Live{live}, one.lives)
}

func TestALiveRowsOutageIs503(t *testing.T) {
	t.Parallel()

	stub := &stubService{live: model.Live{Enabled: true, HorizonTD: "2026-11-30"}, rowsErr: postgres.ReadError(&pgconn.ConnectError{})}

	for _, target := range []string{"/api/v1/pipeline/all", "/api/v1/pipeline/peth"} {
		result := handlertest.Get(t, router(t, stub), target)
		assert.Equal(t, http.StatusServiceUnavailable, result.Status, target)
	}
}
