package service

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
)

// D-56: the date_filter window is the zone day on the stored ET wall clock. Zone 1 is unchanged; an unknown zone keeps
// the v1 window (it selects only the legacy rows of the empty zone).
func TestTradingWindowIsTheZoneDay(t *testing.T) {
	t.Parallel()

	at := func(day, hour int) time.Time { return time.Date(2026, 9, day, hour, 0, 0, 0, time.UTC) }

	for zone, want := range map[string]Window{
		"":       {Start: at(7, 17), End: at(8, 17)},
		"Zone 1": {Start: at(7, 17), End: at(8, 17)},
		"Zone 2": {Start: at(7, 23), End: at(8, 23)},
		"Zone 3": {Start: at(8, 5), End: at(9, 5)},
		"Zone 9": {Start: at(7, 17), End: at(8, 17)},
	} {
		window, err := TradingWindow(zone, "2026-09-08")
		require.NoError(t, err, zone)
		assert.Equal(t, want, *window, zone)
	}
}

func TestEveryReadPassesItsZoneWindow(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	service := New(repository)
	filter := Filter{Zone: "Zone 3", DateFilter: "2026-09-08"}

	_, err := service.List(t.Context(), filter)
	require.NoError(t, err)
	_, err = service.Grouped(t.Context(), filter)
	require.NoError(t, err)

	require.Len(t, repository.queries, 2)

	for _, query := range repository.queries {
		assert.Equal(t, time.Date(2026, 9, 8, 5, 0, 0, 0, time.UTC), query.Window.Start)
		assert.Equal(t, time.Date(2026, 9, 9, 5, 0, 0, 0, time.UTC), query.Window.End)
	}
}

func TestListPassesZone2ToTheRepositoryUnchanged(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository).List(t.Context(), Filter{Zone: "Zone 2", DateFilter: "2026-09-08"})
	require.NoError(t, err)

	require.Len(t, repository.queries, 1)
	assert.Equal(t, "Zone 2", repository.queries[0].Zone)
	assert.Equal(t, time.Date(2026, 9, 7, 23, 0, 0, 0, time.UTC), repository.queries[0].Window.Start,
		"D-56: the Zone 2 day opens 23:00 of D-1")
}

func TestGroupedZone2WithoutRowsStillAnswersSixEmptyChartsOfZone2(t *testing.T) {
	t.Parallel()

	groups, err := New(&stubRepository{}).Grouped(t.Context(), Filter{Zone: "Zone 2", DateFilter: "2026-09-08"})
	require.NoError(t, err)

	require.Len(t, groups, len(model.PairOrder))
	for _, group := range groups {
		assert.Empty(t, group.Records)
		assert.NotNil(t, group.Records, "nothing hide: an empty chart is [] and shown")
		require.NotNil(t, group.Zone)
		assert.Equal(t, "Zone 2", *group.Zone)
	}
}

func TestWinnersAskForTheZone2ChildrenOfItsHeads(t *testing.T) {
	t.Parallel()

	head := row(1, "fx-ethusd", "eGVA")
	head.Zone = new("Zone 2")
	repository := &stubRepository{heads: []model.Record{head}, children: map[string][]model.Record{"Zone 2": {row(2, "fx-ethusd", "None")}}}

	winners, err := New(repository).Winners(t.Context(), Filter{Zone: "Zone 2", DateFilter: "2026-09-08"})
	require.NoError(t, err)

	require.Len(t, winners, 1)
	assert.Equal(t, []string{"Zone 2"}, repository.childCalls)
}
