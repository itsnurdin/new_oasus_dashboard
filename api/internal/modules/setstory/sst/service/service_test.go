package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
)

type stubRepository struct {
	records    []model.Record
	heads      []model.Record
	children   map[string][]model.Record
	err        error
	queries    []RecordQuery
	childCalls []string
	headZones  []string
	dateZones  []string
}

func (s *stubRepository) Records(_ context.Context, query RecordQuery) ([]model.Record, error) {
	s.queries = append(s.queries, query)

	return s.records, s.err
}

func (s *stubRepository) WinnerHeads(_ context.Context, zone string, _ *Window) ([]model.Record, error) {
	s.headZones = append(s.headZones, zone)

	return s.heads, s.err
}

func (s *stubRepository) WinnerChildren(_ context.Context, zone string, _ *Window) ([]model.Record, error) {
	s.childCalls = append(s.childCalls, zone)

	return s.children[zone], s.err
}

func (s *stubRepository) Zones(context.Context) ([]model.ZoneCount, error) { return nil, s.err }

func (s *stubRepository) Dates(_ context.Context, zone string) ([]time.Time, error) {
	s.dateZones = append(s.dateZones, zone)

	return nil, s.err
}

func row(id int64, pair, status string) model.Record {
	return model.Record{ID: id, Pair: pair, Status: new(status), Zone: new("Zone 1")}
}

func TestTradingWindowBoundaries(t *testing.T) {
	t.Parallel()

	window, err := TradingWindow("", "2026-09-08")
	require.NoError(t, err)
	assert.Equal(t, time.Date(2026, 9, 7, 17, 0, 0, 0, time.UTC), window.Start, "7-8 Sep starts 7 Sep 17:00Z")
	assert.Equal(t, time.Date(2026, 9, 8, 17, 0, 0, 0, time.UTC), window.End, "and ends before 8 Sep 17:00Z")

	firstOfMonth, err := TradingWindow("", "2026-09-01")
	require.NoError(t, err)
	assert.Equal(t, time.Date(2026, 8, 31, 17, 0, 0, 0, time.UTC), firstOfMonth.Start, "crosses the month")

	short, err := TradingWindow("", "2026-9-8")
	require.NoError(t, err, "strptime accepts one-digit month and day")
	assert.Equal(t, window, short)

	none, err := TradingWindow("", "")
	require.NoError(t, err)
	assert.Nil(t, none)
}

// The sst clock is the ET wall clock stored as-is (D19), so the window is clock-as-UTC and never shifts with the US DST
// change: TD 11-02 is [1 Nov 17:00, 2 Nov 17:00) on the stored clock, the same 17:00 as in September and October.
func TestTradingWindowIsTheStoredWallClockAfterTheUSDSTChange(t *testing.T) {
	t.Parallel()

	first, err := TradingWindow("", "2026-11-02")
	require.NoError(t, err)
	assert.Equal(t, time.Date(2026, 11, 1, 17, 0, 0, 0, time.UTC), first.Start, "TD 11-02 starts 1 Nov 17:00 on the stored clock")
	assert.Equal(t, time.Date(2026, 11, 2, 17, 0, 0, 0, time.UTC), first.End)
	assert.Equal(t, 24*time.Hour, first.End.Sub(first.Start))

	last, err := TradingWindow("", "2026-11-30")
	require.NoError(t, err)
	assert.Equal(t, time.Date(2026, 11, 29, 17, 0, 0, 0, time.UTC), last.Start)
	assert.Equal(t, time.Date(2026, 11, 30, 17, 0, 0, 0, time.UTC), last.End)

	gap, err := TradingWindow("", "2026-11-01")
	require.NoError(t, err)
	assert.Equal(t, time.Date(2026, 10, 31, 17, 0, 0, 0, time.UTC), gap.Start, "the gap day TD 11-01 is a 24 h stored-clock window")
	assert.Equal(t, time.Date(2026, 11, 1, 17, 0, 0, 0, time.UTC), gap.End)
}

func TestTradingWindowRejects(t *testing.T) {
	t.Parallel()

	for _, value := range []string{"bad", "2026-02-30", "2026-13-01", "26-09-08", "2026-09-08T00:00", " 2026-09-08"} {
		_, err := TradingWindow("", value)
		require.Error(t, err, value)
		assert.Equal(t, apperror.KindValidation, apperror.KindOf(err), value)
	}
}

func TestListAsksNewestFirstWithTheWindow(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository).List(t.Context(), Filter{Zone: "Zone 1", DateFilter: "2026-09-08", Pair: "fx-ethusd"})
	require.NoError(t, err)

	require.Len(t, repository.queries, 1)
	query := repository.queries[0]
	assert.Equal(t, OrderNewestFirst, query.Order)
	assert.True(t, query.WithCreatedAt)
	assert.Equal(t, "Zone 1", query.Zone)
	assert.Equal(t, "fx-ethusd", query.Pair)
	assert.Equal(t, time.Date(2026, 9, 7, 17, 0, 0, 0, time.UTC), query.Window.Start)
}

func TestListRejectsABadDateBeforeTheDatabase(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository).List(t.Context(), Filter{DateFilter: "not-a-date"})

	assert.Equal(t, apperror.KindValidation, apperror.KindOf(err))
	assert.Empty(t, repository.queries)
}

func TestGroupedFillsEveryChartInGsheetOrder(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{records: []model.Record{
		row(31978, "fx-ethusd", "#dePrio"), row(31977, "fx-ethusd", "None"), row(31976, "fx-ethusd", "None"),
		row(10, "poly-btcusd", "None"),
	}}

	groups, err := New(repository).Grouped(t.Context(), Filter{Zone: "Zone 1", DateFilter: "2026-09-08"})
	require.NoError(t, err)

	pairs := make([]string, 0, len(groups))
	for _, group := range groups {
		pairs = append(pairs, group.Pair)
	}

	assert.Equal(t, model.PairOrder, pairs)
	assert.Equal(t, OrderByPairNewestFirst, repository.queries[0].Order)

	fxeth := groups[2]
	assert.Len(t, fxeth.Records, 3, "nothing hide: every record of the minute stays")
	assert.Equal(t, "#dePrio", fxeth.Status)

	peth := groups[0]
	assert.Empty(t, peth.Records)
	assert.NotNil(t, peth.Records, "an empty chart serialises as []")
	assert.Equal(t, "None", peth.Status)
	assert.Equal(t, "Zone 1", *peth.Zone)

	assert.Equal(t, "None", groups[1].Status, "only None rows keep None")
}

func TestGroupedStatusIsTheNewestRowThatCarriesOne(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{records: []model.Record{
		row(5, "poly-ethusd", ""), row(4, "poly-ethusd", "None"), row(3, "poly-ethusd", "#tSP-2"), row(2, "poly-ethusd", "#tSP-1"),
	}}

	groups, err := New(repository).Grouped(t.Context(), Filter{})
	require.NoError(t, err)
	assert.Equal(t, "#tSP-2", groups[0].Status)
	assert.Empty(t, *groups[1].Zone, "a filler chart takes the empty zone when no zone filter is set")
}

func TestGroupedPutsUnknownPairsAfterTheSixCharts(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{records: []model.Record{row(1, "a-legacy", "None"), row(2, "poly-ethusd", "None")}}

	groups, err := New(repository).Grouped(t.Context(), Filter{})
	require.NoError(t, err)
	require.Len(t, groups, 7)
	assert.Equal(t, "a-legacy", groups[6].Pair)
}

func TestGroupedPropagatesRepositoryErrors(t *testing.T) {
	t.Parallel()

	_, err := New(&stubRepository{err: errors.New("down")}).Grouped(t.Context(), Filter{})
	require.Error(t, err)
}

func TestWinnersGroupChildrenPerChartInGsheetOrder(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{
		heads: []model.Record{row(7, "amarket-ethusd", "iWinner-2")},
		children: map[string][]model.Record{"Zone 1": {
			row(1, "amarket-btcusd", "None"), row(2, "fx-ethusd", "#tSP-1"), row(3, "fx-ethusd", "None"), row(4, "fx-ethusd", "#dePrio"),
			row(5, "poly-ethusd", "None"),
		}},
	}

	winners, err := New(repository).Winners(t.Context(), Filter{DateFilter: "2026-09-08"})
	require.NoError(t, err)
	require.Len(t, winners, 1)
	assert.Equal(t, []string{"Zone 1"}, repository.childCalls, "children use the winner's zone")

	children := winners[0].Children
	require.Len(t, children, 3)
	assert.Equal(t, []string{"poly-ethusd", "fx-ethusd", "amarket-btcusd"}, []string{children[0].Pair, children[1].Pair, children[2].Pair})
	assert.Equal(t, "#dePrio", children[1].Status, "the newest status in ascending order wins")
	assert.Len(t, children[1].History, 3)
}
