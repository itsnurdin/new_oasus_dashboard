package handler

import (
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

// M4: a missing, empty or default zone is the path as before: the stub's Rows/Live, never ZoneRows.
func TestADefaultZoneIsTheExistingPathOnBothRoutes(t *testing.T) {
	t.Parallel()

	for _, query := range []string{"", "?zone=", "?zone=Zone%201", "?zone=Zone%201&limit=10"} {
		for _, path := range []string{"/api/v1/pipeline/all", "/api/v1/pipeline/peth"} {
			stub := &stubService{}
			result := handlertest.Get(t, router(t, stub), path+query)

			require.Equal(t, http.StatusOK, result.Status, path+query)
			assert.Empty(t, stub.zoneRowsZones, path+query)
			assert.Equal(t, 1, stub.liveCalls, path+query)
			assert.Contains(t, string(result.Body), `"2026-09-01 17:05:00"`, path+query)
		}
	}
}

func TestAnotherZoneReadsTheZoneRowsWithTheSameEnvelope(t *testing.T) {
	t.Parallel()

	stub := &stubService{}
	result := handlertest.Get(t, router(t, stub), "/api/v1/pipeline/all?zone=Zone%202&date_from=2026-09-01&limit=7")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"data":{"aeth":[],"abtc":[],"peth":[{"time":"2026-09-07 23:05:00","MR":"2"}],"pbtc":[],"fxeth":[],"fxbtc":[]},`+
		`"pairs":["aeth","abtc","peth","pbtc","fxeth","fxbtc"],"columns":["time","MR"],"date_from":"2026-09-01",`+
		`"date_to":null,"total":1}`, string(result.Body))
	assert.Equal(t, []string{"Zone 2", "Zone 2", "Zone 2", "Zone 2", "Zone 2", "Zone 2"}, stub.zoneRowsZones)
	assert.Equal(t, []int{7, 7, 7, 7, 7, 7}, stub.limits)
	assert.Zero(t, stub.liveCalls, "the live switch of Zone 1 is not read for another zone")
}

func TestAnotherZoneOnOneChart(t *testing.T) {
	t.Parallel()

	stub := &stubService{}
	result := handlertest.Get(t, router(t, stub), "/api/v1/pipeline/peth?zone=Zone%209")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"pair":"peth","data":[{"time":"2026-09-07 23:05:00","MR":"2"}],"columns":["time","MR"],`+
		`"date_from":null,"date_to":null,"count":1}`, string(result.Body))
	assert.Equal(t, []string{"Zone 9"}, stub.zoneRowsZones, "an unknown zone is asked for as written")
	assert.Zero(t, stub.liveCalls)
}

func TestTheZoneIsNeverNormalised(t *testing.T) {
	t.Parallel()

	for query, want := range map[string]string{"%20Zone%201": " Zone 1", "zone%201": "zone 1", "Zone%201%20": "Zone 1 "} {
		stub := &stubService{}
		result := handlertest.Get(t, router(t, stub), "/api/v1/pipeline/peth?zone="+query)

		require.Equal(t, http.StatusOK, result.Status)
		assert.Equal(t, []string{want}, stub.zoneRowsZones, "only the exact text 'Zone 1' is the default")
	}
}

func TestAZoneLongerThan200CharactersIs422AndAnUnknownChartStays404(t *testing.T) {
	t.Parallel()

	for target, status := range map[string]int{
		"/api/v1/pipeline/all?zone=" + strings.Repeat("z", 201):  http.StatusUnprocessableEntity,
		"/api/v1/pipeline/peth?zone=" + strings.Repeat("z", 201): http.StatusUnprocessableEntity,
		"/api/v1/pipeline/not-a-chart?zone=Zone%202":             http.StatusNotFound,
	} {
		result := handlertest.Get(t, router(t, &stubService{}), target)
		assert.Equal(t, status, result.Status, target)
		handlertest.DecodeProblem(t, result)
	}

	ok := handlertest.Get(t, router(t, &stubService{}), "/api/v1/pipeline/peth?zone="+strings.Repeat("z", 200))
	assert.Equal(t, http.StatusOK, ok.Status)
}
