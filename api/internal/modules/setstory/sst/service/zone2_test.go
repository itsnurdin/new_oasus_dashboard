package service

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
)

// The trading-day window stays [D-1 17:00Z, D 17:00Z) for every zone (v1 parity, one function): Zone 2 is [D-1 23:00, D 17:00)
// and lies inside it, so the zone WHERE clause does the cut and the window needs no zone argument.
func TestZone2WindowIsTheSameFunctionAndSupersetOfTheZone2Range(t *testing.T) {
	t.Parallel()

	window, err := TradingWindow("2026-09-08")
	require.NoError(t, err)

	zone2Start := time.Date(2026, 9, 7, 23, 0, 0, 0, time.UTC)
	zone2End := time.Date(2026, 9, 8, 17, 0, 0, 0, time.UTC)
	assert.False(t, zone2Start.Before(window.Start), "Zone 2 starts inside the window")
	assert.True(t, zone2Start.Before(window.End))
	assert.Equal(t, window.End, zone2End, "both zones end at 17:00")
}

func TestListPassesZone2ToTheRepositoryUnchanged(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository).List(t.Context(), Filter{Zone: "Zone 2", DateFilter: "2026-09-08"})
	require.NoError(t, err)

	require.Len(t, repository.queries, 1)
	assert.Equal(t, "Zone 2", repository.queries[0].Zone)
	assert.Equal(t, time.Date(2026, 9, 7, 17, 0, 0, 0, time.UTC), repository.queries[0].Window.Start,
		"the fetch window is not narrowed for Zone 2")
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
