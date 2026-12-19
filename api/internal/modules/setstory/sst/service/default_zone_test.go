package service

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// M1: a missing zone is Zone 1 plus the legacy empty zone, never "all zones" (otherwise Zone 2 rows leak into a
// zone-less caller once serve_sst is on). The repository always receives a concrete zone.
func TestMissingZoneMeansTheDefaultZoneForList(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository).List(t.Context(), Filter{DateFilter: "2026-09-08"})
	require.NoError(t, err)

	require.Len(t, repository.queries, 1)
	assert.Equal(t, DefaultZone, repository.queries[0].Zone)
	assert.Equal(t, "Zone 1", DefaultZone)
}

func TestMissingZoneMeansTheDefaultZoneForGrouped(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	groups, err := New(repository).Grouped(t.Context(), Filter{})
	require.NoError(t, err)

	require.Len(t, repository.queries, 1)
	assert.Equal(t, DefaultZone, repository.queries[0].Zone)

	for _, group := range groups {
		require.NotNil(t, group.Zone)
		assert.Empty(t, *group.Zone, "the empty chart keeps echoing the zone the caller sent (v1 body unchanged)")
	}
}

func TestMissingZoneMeansTheDefaultZoneForWinners(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository).Winners(t.Context(), Filter{DateFilter: "2026-09-08"})
	require.NoError(t, err)

	assert.Equal(t, []string{DefaultZone}, repository.headZones)
}

func TestMissingZoneMeansTheDefaultZoneForDates(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository).Dates(t.Context(), "")
	require.NoError(t, err)

	assert.Equal(t, []string{DefaultZone}, repository.dateZones)
}

func TestAnExplicitZoneIsPassedVerbatim(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	svc := New(repository)
	zones := []string{"Zone 2", "Zone 9", " Zone 1", "zone 1"}

	for _, zone := range zones {
		_, err := svc.Dates(t.Context(), zone)
		require.NoError(t, err)

		_, err = svc.List(t.Context(), Filter{Zone: zone})
		require.NoError(t, err)
	}

	assert.Equal(t, zones, repository.dateZones)
	require.Len(t, repository.queries, len(zones))

	for position, zone := range zones {
		assert.Equal(t, zone, repository.queries[position].Zone, "no trim, no case folding")
	}
}
