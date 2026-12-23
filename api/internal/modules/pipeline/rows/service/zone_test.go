package service

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/repository"
)

// fakeZones stands in for the zone-keyed ledger views (oasus.pipeline_v1_row_zone, oasus_v1.pipeline_live_row_zone).
type fakeZones struct {
	released    []model.LiveRecord
	live        []model.LiveRecord
	releasedErr error
	liveErr     error
	calls       []string
	spans       []model.Range
}

func (f *fakeZones) ReleasedRows(_ context.Context, zone string, chart model.Chart, span model.Range) ([]model.LiveRecord, error) {
	f.calls = append(f.calls, "released:"+zone+":"+string(chart))
	f.spans = append(f.spans, span)

	return f.released, f.releasedErr
}

func (f *fakeZones) LiveRows(_ context.Context, zone string, chart model.Chart, span model.Range) ([]model.LiveRecord, error) {
	f.calls = append(f.calls, "live:"+zone+":"+string(chart))
	f.spans = append(f.spans, span)

	return f.live, f.liveErr
}

func zone2Fake() *fakeZones {
	return &fakeZones{
		released: []model.LiveRecord{
			{Cells: liveCells("2026-09-08 07:00:00", "z2-post", "nothing")},
			{Cells: liveCells("2026-09-07 23:05:00", "z2-pre", "nothing")},
		},
		live: []model.LiveRecord{{Cells: liveCells("2026-12-01 09:30:00", "z2-live", "nothing")}},
	}
}

func TestIsDefaultZone(t *testing.T) {
	t.Parallel()

	for zone, want := range map[string]bool{
		"": true, "Zone 1": true, "Zone 2": false, "zone 1": false, " Zone 1": false, "Zone 1 ": false, "Zone 9": false,
	} {
		assert.Equal(t, want, IsDefaultZone(zone), "%q", zone)
	}
}

func TestZoneRowsOfAnotherZoneReadTheZoneLedgerAndSortByTime(t *testing.T) {
	t.Parallel()

	zones := zone2Fake()
	service := New(repository.New(writePbtc(t)), false, WithZones(zones, nil))
	columns, err := service.Columns(t.Context())
	require.NoError(t, err)

	rows, err := service.ZoneRows(t.Context(), "Zone 2", model.PBTC, model.Range{}, 500, columns)
	require.NoError(t, err)

	assert.Equal(t, []string{
		"2026-09-07 23:05:00 z2-pre", "2026-09-08 07:00:00 z2-post", "2026-12-01 09:30:00 z2-live",
	}, times(rows), "released rows then live rows, sorted by time; no CSV row of Zone 1 appears")
	assert.Equal(t, columns, rows[0].Columns, "same served columns as Zone 1")
	assert.Equal(t, "1xn", rows[0].Value("crossnum"), "values are stripped like CSV values")
	assert.Equal(t, []string{"released:Zone 2:pbtc", "live:Zone 2:pbtc"}, zones.calls, "the zone is passed verbatim")
}

func TestZoneRowsKeepTheV1DateFilterAndTheCap(t *testing.T) {
	t.Parallel()

	zones := zone2Fake()
	service := New(repository.New(""), false, WithZones(zones, nil))
	columns, _ := service.Columns(t.Context())

	span := model.Range{From: new("2026-09-08"), To: new("2026-09-08")}
	rows, err := service.ZoneRows(t.Context(), "Zone 2", model.PBTC, span, 500, columns)
	require.NoError(t, err)
	assert.Equal(t, []string{"2026-09-08 07:00:00 z2-post"}, times(rows), "time[:10] string filter")
	assert.Equal(t, span, zones.spans[0], "the span reaches the zone reads")

	rows, err = service.ZoneRows(t.Context(), "Zone 2", model.PBTC, model.Range{}, 2, columns)
	require.NoError(t, err)
	assert.Equal(t, []string{"2026-09-07 23:05:00 z2-pre", "2026-09-08 07:00:00 z2-post"}, times(rows), "cap after the sort")
}

func TestAZoneWithoutRowsIsEmptyNeverZone1Rows(t *testing.T) {
	t.Parallel()

	csv := writePbtc(t)
	columns := model.DisplayColumns()

	tests := map[string]*Service{
		"ledger answers nothing": New(repository.New(csv), false, WithZones(&fakeZones{}, nil)),
		"no zone adapter":        New(repository.New(csv), false),
	}

	for name, service := range tests {
		rows, err := service.ZoneRows(t.Context(), "Zone 9", model.PBTC, model.Range{}, 500, columns)
		require.NoError(t, err, name)
		assert.Empty(t, rows, name)
		assert.NotNil(t, rows, name)
	}
}

func TestADefaultZoneNeverTouchesTheZoneRepositoryAndIsByteIdentical(t *testing.T) {
	t.Parallel()

	zones := zone2Fake()
	live := liveOn()
	withZones := New(repository.New(writePbtc(t)), false, WithLive(live, nil), WithZones(zones, nil))
	without := New(repository.New(writePbtc(t)), false, WithLive(liveOn(), nil))

	columns, err := withZones.Columns(t.Context())
	require.NoError(t, err)

	state := live.live

	want, err := without.Rows(t.Context(), model.PBTC, model.Range{}, 500, columns, liveOn().live)
	require.NoError(t, err)

	got, err := withZones.Rows(t.Context(), model.PBTC, model.Range{}, 500, columns, state)
	require.NoError(t, err)
	assert.Equal(t, want, got, "Rows ignores the zone adapter")

	for _, zone := range []string{"", "Zone 1"} {
		viaZoneRows, err := withZones.ZoneRows(t.Context(), zone, model.PBTC, model.Range{}, 500, columns)
		require.NoError(t, err)
		assert.Equal(t, want, viaZoneRows, "the default zone %q is the existing path", zone)
	}

	assert.Empty(t, zones.calls, "the zone ledger is never read for the default zone")
}

func TestAZoneReadErrorIsReturned(t *testing.T) {
	t.Parallel()

	boom := errors.New("boom")

	for name, zones := range map[string]*fakeZones{
		"released": {releasedErr: boom},
		"live":     {liveErr: boom},
	} {
		service := New(repository.New(""), false, WithZones(zones, nil))

		_, err := service.ZoneRows(t.Context(), "Zone 2", model.PBTC, model.Range{}, 500, model.DisplayColumns())
		assert.ErrorIs(t, err, boom, name)
	}
}

func TestAZoneLedgerThatIsNotInstalledReadsAsEmptyAndIsLogged(t *testing.T) {
	t.Parallel()

	var logs bytes.Buffer

	zones := &fakeZones{releasedErr: model.ErrZoneLedgerMissing, liveErr: model.ErrZoneLedgerMissing}
	service := New(repository.New(""), false, WithZones(zones, slog.New(slog.NewTextHandler(&logs, nil))))

	rows, err := service.ZoneRows(t.Context(), "Zone 2", model.PBTC, model.Range{}, 500, model.DisplayColumns())
	require.NoError(t, err, "a missing ledger is an empty zone, not a failure")
	assert.Empty(t, rows)
	assert.Contains(t, logs.String(), "zone Single Story ledger not installed")
}

// D-56: date_from and date_to are calendar dates in every zone. The web needs the whole dates: a Zone 2 MC that still runs
// at 23:00 of date_to keeps its 23:00-23:59 rows on the page of its owner day.
func TestZoneRowsFilterByTheCalendarDateInEveryZone(t *testing.T) {
	t.Parallel()

	zones := &fakeZones{}
	for _, at := range []string{
		"2026-09-07 23:59:00", "2026-09-08 00:00:00", "2026-09-08 04:59:00", "2026-09-08 23:30:00", "2026-09-09 00:00:00",
		"no clock", "2026-09-08",
	} {
		zones.released = append(zones.released, model.LiveRecord{Cells: map[string]string{"time": at}})
	}

	service := New(repository.New(""), false, WithZones(zones, nil))
	span := model.Range{From: new("2026-09-08"), To: new("2026-09-08")}

	for _, zone := range []string{"Zone 2", "Zone 3", "Zone 9"} {
		rows, err := service.ZoneRows(t.Context(), zone, model.PBTC, span, 500, []string{"time"})
		require.NoError(t, err)
		assert.Equal(t, []string{"2026-09-08", "2026-09-08 00:00:00", "2026-09-08 04:59:00", "2026-09-08 23:30:00"},
			values(rows, "time"), zone)
	}
}

func values(rows []model.Row, column string) []string {
	found := make([]string, 0, len(rows))
	for _, row := range rows {
		found = append(found, row.Value(column))
	}

	return found
}
