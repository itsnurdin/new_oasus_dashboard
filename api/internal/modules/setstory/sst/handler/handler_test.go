package handler

import (
	"context"
	"errors"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

type stubService struct {
	records []model.Record
	groups  []service.PairGroup
	winners []service.Winner
	zones   []model.ZoneCount
	dates   []time.Time
	err     error
	filter  service.Filter
	// datesZone is the zone the last /dates call passed to the service.
	datesZone string
}

func (s *stubService) List(_ context.Context, filter service.Filter) ([]model.Record, error) {
	s.filter = filter
	if s.err != nil {
		return nil, s.err
	}

	if _, err := service.TradingWindow(filter.Zone, filter.DateFilter); err != nil {
		return nil, err
	}

	return s.records, nil
}

func (s *stubService) Grouped(_ context.Context, filter service.Filter) ([]service.PairGroup, error) {
	s.filter = filter

	return s.groups, s.err
}

func (s *stubService) Winners(context.Context, service.Filter) ([]service.Winner, error) {
	return s.winners, s.err
}

func (s *stubService) Zones(context.Context) ([]model.ZoneCount, error) { return s.zones, s.err }

func (s *stubService) Dates(_ context.Context, zone string) ([]time.Time, error) {
	s.datesZone = zone

	return s.dates, s.err
}

func moment(value string) *time.Time {
	parsed, err := time.Parse(time.RFC3339Nano, value)
	if err != nil {
		panic(err)
	}

	return &parsed
}

func router(t *testing.T, stub *stubService) *gin.Engine {
	t.Helper()

	engine, group := handlertest.NewRouter(t)
	New(stub).RegisterRoutes(group)

	return engine
}

// fxeth8Sep is the 8 Sep 02:55 minute of fxeth (trading day 7-8 Sep) that the old page collapsed to one status.
func fxeth8Sep() model.Record {
	return model.Record{
		ID: 31978, Timestamp: moment("2026-09-08T02:55:00Z"), Date: moment("2026-09-08T00:00:00Z"), Pair: "fx-ethusd",
		StoryAction: new("regSVA"), Type: new("Action Close"), Zone: new("Zone 1"), DetectionZone: nil,
		Status: new("#dePrio"), Pips: new(12.0), AqNum: nil, AqType: new("x"), Action: new("Action Close"),
		Glossary:  []*string{new("fail interrupt - {SVA.3-1regSVA}")},
		CreatedAt: moment("2026-11-21T21:45:00.123456Z"),
	}
}

func TestListWritesTheV1BodyByteForByte(t *testing.T) {
	t.Parallel()

	stub := &stubService{records: []model.Record{fxeth8Sep()}}
	result := handlertest.Get(t, router(t, stub), "/api/v1/sst/?zone=Zone%201&date_filter=2026-09-08&pair=fx-ethusd")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, "application/json", result.ContentType)
	assert.Equal(t, service.Filter{Zone: "Zone 1", DateFilter: "2026-09-08", Pair: "fx-ethusd"}, stub.filter)
	assert.Equal(t, `{"success":true,"count":1,"data":[{"id":31978,"timestamp":"2026-09-08T02:55:00+00:00",`+
		`"date":"2026-09-08","pair":"fx-ethusd","story_action":"regSVA","type":"Action Close","zone":"Zone 1",`+
		`"detection_zone":null,"status":"#dePrio","pips":12.0,"aq_num":null,"aq_type":"x","action":"Action Close",`+
		`"glossary":["fail interrupt - {SVA.3-1regSVA}"],"created_at":"2026-11-21T21:45:00.123456+00:00"}]}`, string(result.Body))
}

func TestListWithoutRowsAnswersAnEmptyArray(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v1/sst/")

	require.Equal(t, http.StatusOK, result.Status)
	assert.JSONEq(t, `{"success":true,"count":0,"data":[]}`, string(result.Body))
}

func TestListRejectsABadDateAsAProblem(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v1/sst/?date_filter=not-a-date")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, "validation-error", problem.Slug())
	assert.True(t, problem.HasParameter("date_filter"))
}

func TestTheSlashlessPathIsNotTheV1Path(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v1/sst")
	assert.Equal(t, http.StatusNotFound, result.Status, "no silent redirect; the FE calls /api/v1/sst/")
}

func TestGroupedKeepsTheEmptyChart(t *testing.T) {
	t.Parallel()

	stub := &stubService{groups: []service.PairGroup{
		{Pair: "poly-ethusd", Zone: new("Zone 1"), Records: []model.Record{}, Status: "None"},
		{Pair: "fx-ethusd", Zone: new("Zone 1"), Records: []model.Record{fxeth8Sep()}, Status: "#dePrio"},
	}}
	result := handlertest.Get(t, router(t, stub), "/api/v1/sst/grouped?zone=Zone%201&date_filter=2026-09-08")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"success":true,"pairs_count":2,"data":[`+
		`{"pair":"poly-ethusd","zone":"Zone 1","records":[],"status":"None","count":0},`+
		`{"pair":"fx-ethusd","zone":"Zone 1","records":[{"id":31978,"timestamp":"2026-09-08T02:55:00+00:00",`+
		`"date":"2026-09-08","story_action":"regSVA","type":"Action Close","detection_zone":null,"status":"#dePrio",`+
		`"pips":12.0,"aq_num":null,"aq_type":"x","action":"Action Close","glossary":["fail interrupt - {SVA.3-1regSVA}"]}],`+
		`"status":"#dePrio","count":1}]}`, string(result.Body))
}

func TestWinnersWritesIntegerZeroForNullPips(t *testing.T) {
	t.Parallel()

	head := fxeth8Sep()
	head.Pips = nil
	child := fxeth8Sep()
	child.DetectionZone = new("PostZone")

	stub := &stubService{winners: []service.Winner{{Head: head, Children: []service.ChildGroup{
		{Pair: "fx-ethusd", Status: "#dePrio", History: []model.Record{child}},
	}}}}
	result := handlertest.Get(t, router(t, stub), "/api/v1/sst/winners")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"success":true,"winners_count":1,"data":[{"id":"winner-31978","date":"2026-09-08",`+
		`"timestamp":"02:55:00","pair":"fx-ethusd","story_action":"regSVA","domain":"Action Close","zone":"Zone 1",`+
		`"status":"#dePrio","pips":0,"glossary":["fail interrupt - {SVA.3-1regSVA}"],"children":[{"pair":"fx-ethusd",`+
		`"status":"#dePrio","history":[{"zone":"PostZone","time":"02:55:00","pips":12.0,"aq_num":null,"aq_type":"x",`+
		`"action":"Action Close","glossary":["fail interrupt - {SVA.3-1regSVA}"]}]}]}]}`, string(result.Body))
}

func TestZonesAndDates(t *testing.T) {
	t.Parallel()

	stub := &stubService{
		zones: []model.ZoneCount{{Zone: "Zone 1", Count: 1160}},
		dates: []time.Time{*moment("2026-09-30T00:00:00Z"), *moment("2025-05-02T00:00:00Z")},
	}
	engine := router(t, stub)

	zones := handlertest.Get(t, engine, "/api/v1/sst/zones")
	assert.Equal(t, `{"success":true,"zones":[{"zone":"Zone 1","count":1160}]}`, string(zones.Body))

	dates := handlertest.Get(t, engine, "/api/v1/sst/dates")
	assert.Equal(t, `{"success":true,"dates":["2026-09-30","2025-05-02"]}`, string(dates.Body))
}

func TestStoreFailuresBecomeProblems(t *testing.T) {
	t.Parallel()

	engine := router(t, &stubService{err: apperror.Unavailable("down", errors.New("dial tcp"))})

	for _, target := range []string{"/api/v1/sst/", "/api/v1/sst/grouped", "/api/v1/sst/winners", "/api/v1/sst/zones", "/api/v1/sst/dates"} {
		result := handlertest.Get(t, engine, target)
		assert.Equal(t, http.StatusServiceUnavailable, result.Status, target)
		assert.NotContains(t, string(result.Body), "dial tcp", "the cause is logged, never sent")
	}
}

func TestListAndGroupedCarryMaxCapOnlyWhenTheColumnsExist(t *testing.T) {
	t.Parallel()

	withColumns := fxeth8Sep()
	withColumns.MaxCap = &model.MaxCap{Value: new(4.5), Cumulative: new(9.5)}

	nullRow := fxeth8Sep()
	nullRow.MaxCap = &model.MaxCap{}

	stub := &stubService{
		records: []model.Record{withColumns, nullRow, fxeth8Sep()},
		groups:  []service.PairGroup{{Pair: "fx-ethusd", Records: []model.Record{withColumns, nullRow, fxeth8Sep()}, Status: "None"}},
	}
	engine := router(t, stub)

	for _, target := range []string{"/api/v1/sst/", "/api/v1/sst/grouped"} {
		result := handlertest.Get(t, engine, target)
		require.Equal(t, http.StatusOK, result.Status, target)

		body := string(result.Body)
		assert.Contains(t, body, `"max_cap":4.5,"max_cap_cum":9.5`, target)
		assert.Contains(t, body, `"max_cap":null,"max_cap_cum":null`, target)
		assert.Equal(t, 2, strings.Count(body, `"max_cap":`), "%s: the row of a table without the columns has no key", target)
	}
}
