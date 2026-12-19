package handler

import (
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

// Zone 2 is just another zone value: the handler hands it to the service untouched (no enum, no trim, no case folding).
func TestZone2PassesThroughEveryRouteUnchanged(t *testing.T) {
	t.Parallel()

	for _, target := range []string{
		"/api/v1/sst/?zone=Zone%202&date_filter=2026-09-08",
		"/api/v1/sst/grouped?zone=Zone%202&date_filter=2026-09-08",
	} {
		stub := &stubService{}
		result := handlertest.Get(t, router(t, stub), target)

		require.Equal(t, http.StatusOK, result.Status, target)
		assert.Equal(t, "Zone 2", stub.filter.Zone, target)
		assert.Equal(t, "2026-09-08", stub.filter.DateFilter, target)
	}
}

func TestZoneIsNeverNormalised(t *testing.T) {
	t.Parallel()

	for query, want := range map[string]string{"%20Zone%202": " Zone 2", "zone%202": "zone 2", "Zone%202%20": "Zone 2 "} {
		stub := &stubService{}
		result := handlertest.Get(t, router(t, stub), "/api/v1/sst/grouped?zone="+query)

		require.Equal(t, http.StatusOK, result.Status)
		assert.Equal(t, want, stub.filter.Zone, "v1 parity: the value is bound as sent")
	}
}

func TestGroupedZone2KeepsTheEmptyChartsAndEchoesTheZone(t *testing.T) {
	t.Parallel()

	stub := &stubService{groups: []service.PairGroup{
		{Pair: "poly-ethusd", Zone: new("Zone 2"), Records: []model.Record{}, Status: "None"},
	}}
	result := handlertest.Get(t, router(t, stub), "/api/v1/sst/grouped?zone=Zone%202&date_filter=2026-09-08")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"success":true,"pairs_count":1,"data":[`+
		`{"pair":"poly-ethusd","zone":"Zone 2","records":[],"status":"None","count":0}]}`, string(result.Body))
}

func TestZonesListsZone2WithItsCount(t *testing.T) {
	t.Parallel()

	stub := &stubService{zones: []model.ZoneCount{{Zone: "Zone 1", Count: 1160}, {Zone: "Zone 2", Count: 42}}}
	result := handlertest.Get(t, router(t, stub), "/api/v1/sst/zones")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"success":true,"zones":[{"zone":"Zone 1","count":1160},{"zone":"Zone 2","count":42}]}`, string(result.Body))
}

// M3: /dates takes an optional zone, handed to the service verbatim; absent stays the empty string (the service owns
// the default).
func TestDatesPassesTheZoneToTheService(t *testing.T) {
	t.Parallel()

	for target, want := range map[string]string{
		"/api/v1/sst/dates":                     "",
		"/api/v1/sst/dates?zone=Zone%202":       "Zone 2",
		"/api/v1/sst/dates?zone=%20Zone%202%20": " Zone 2 ",
		"/api/v1/sst/dates?zone=Zone%209":       "Zone 9",
	} {
		stub := &stubService{dates: []time.Time{*moment("2026-09-08T00:00:00Z")}}
		result := handlertest.Get(t, router(t, stub), target)

		require.Equal(t, http.StatusOK, result.Status, target)
		assert.Equal(t, `{"success":true,"dates":["2026-09-08"]}`, string(result.Body), target)
		assert.Equal(t, want, stub.datesZone, target)
	}
}

func TestDatesRejectsAZoneLongerThan200Characters(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v1/sst/dates?zone="+strings.Repeat("z", 201))

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
}
