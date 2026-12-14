package service

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/repository"
)

// pbtcCSV ends on the horizon TD 2026-11-30 and holds one stray row of TD 2026-12-01 (17:05 is after 17:00 ET).
const pbtcCSV = "time,crossnum,MR,TpPdLnum,TpPdLtime,MC_id,action,route,EntryType,ExitType,AQnum,AQGTAtype,DomainName," +
	"cross,open,close,formula\n" +
	"2026-11-30 16:59:00,2xn,1,,,b1,nothing,r,,,,,,x,1,2,f\n" +
	"2026-11-30 17:05:00,9xn,9,,,stray,nothing,r,,,,,,x,1,2,f\n" +
	"2026-11-29 18:00:00,1xn,1,,,b0,nothing,r,,,,,,x,1,2,f\n"

type fakeLive struct {
	live      model.Live
	liveErr   error
	records   []model.LiveRecord
	rowsErr   error
	rowsCalls []model.Chart
	spans     []model.Range
}

func (f *fakeLive) Serving(context.Context) (model.Live, error) { return f.live, f.liveErr }

func (f *fakeLive) Rows(_ context.Context, chart model.Chart, span model.Range) ([]model.LiveRecord, error) {
	f.rowsCalls = append(f.rowsCalls, chart)
	f.spans = append(f.spans, span)

	return f.records, f.rowsErr
}

func liveCells(at, mcID, seqHint string) map[string]string {
	return map[string]string{
		"time": at, "crossnum": " 1xn ", "MR": "1", "TpPdLnum": "", "TpPdLtime": "", "MC_id": mcID, "action": seqHint,
		"route": "r", "EntryType": "", "ExitType": "", "AQnum": "", "AQGTAtype": "SingleAction", "DomainName": "",
		"cross": "c", "open": "1", "close": "2", "formula": "f",
	}
}

func writePbtc(t *testing.T) string {
	t.Helper()

	dir := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(dir, "pbtc_V5_maincrypto.csv"), []byte(pbtcCSV), 0o600))

	return dir
}

func liveOn() *fakeLive {
	return &fakeLive{
		live: model.Live{Enabled: true, HorizonTD: "2026-11-30"},
		records: []model.LiveRecord{
			{Cells: liveCells("2026-12-01 09:30:00", "l2", "first")},
			{Cells: liveCells("2026-12-01 09:30:00", "l3", "second")},
			{Cells: liveCells("2026-11-30 17:01:00", "l1", "nothing")},
		},
	}
}

func times(rows []model.Row) []string {
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		out = append(out, row.Value("time")+" "+row.Value("MC_id"))
	}

	return out
}

func TestLiveRowsFollowTheCSVAndReplaceItsRowsAboveTheHorizon(t *testing.T) {
	t.Parallel()

	live := liveOn()
	service := New(repository.New(writePbtc(t)), false, WithLive(live, nil))
	columns, err := service.Columns(t.Context())
	require.NoError(t, err)

	state, err := service.Live(t.Context())
	require.NoError(t, err)

	rows, err := service.Rows(t.Context(), model.PBTC, model.Range{}, 500, columns, state)
	require.NoError(t, err)

	assert.Equal(t, []string{
		"2026-11-29 18:00:00 b0", "2026-11-30 16:59:00 b1",
		"2026-11-30 17:01:00 l1", "2026-12-01 09:30:00 l2", "2026-12-01 09:30:00 l3",
	}, times(rows), "CSV rows of TD <= horizon, then the live rows by time (same minute: ledger order kept); the "+
		"stray CSV row of TD 2026-12-01 is owned by the ledger")
	assert.Equal(t, columns, rows[3].Columns, "live rows carry the same served columns")
	assert.Equal(t, "1xn", rows[3].Value("crossnum"), "values are stripped like CSV values")
	assert.Equal(t, "SingleAction", rows[3].Value("AQGTAtype"))
	assert.Equal(t, []model.Chart{model.PBTC}, live.rowsCalls)
}

func TestAllColumnsModeShowsTheExtraLiveCellsOfTheCSVHeader(t *testing.T) {
	t.Parallel()

	service := New(repository.New(writePbtc(t)), true, WithLive(liveOn(), nil))
	columns, err := service.Columns(t.Context())
	require.NoError(t, err)
	require.Len(t, columns, 17)

	rows, err := service.Rows(t.Context(), model.PBTC, model.Range{}, 500, columns, model.Live{Enabled: true, HorizonTD: "2026-11-30"})
	require.NoError(t, err)
	assert.Equal(t, "f", rows[len(rows)-1].Value("formula"))
}

func TestServingOffIsTheCSVOnly(t *testing.T) {
	t.Parallel()

	for name, live := range map[string]*fakeLive{
		"switch off":      {live: model.Live{}},
		"read fails":      {liveErr: errors.New("connection refused")},
		"no live adapter": nil,
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()

			var options []Option
			if live != nil {
				options = append(options, WithLive(live, slog.New(slog.DiscardHandler)))
			}

			service := New(repository.New(writePbtc(t)), false, options...)
			columns, _ := service.Columns(t.Context())

			state, err := service.Live(t.Context())
			require.NoError(t, err, "an unreadable switch degrades to the CSV rows, it never fails v1")
			assert.False(t, state.Enabled)

			rows, err := service.Rows(t.Context(), model.PBTC, model.Range{}, 500, columns, state)
			require.NoError(t, err)
			assert.Equal(t, []string{
				"2026-11-29 18:00:00 b0", "2026-11-30 16:59:00 b1", "2026-11-30 17:05:00 stray",
			}, times(rows), "identical to the CSV-only answer")

			if live != nil {
				assert.Empty(t, live.rowsCalls, "no live read while serving is off")
			}
		})
	}
}

func TestAnUnreadableSwitchIsLogged(t *testing.T) {
	t.Parallel()

	var logs bytes.Buffer

	service := New(repository.New(""), false,
		WithLive(&fakeLive{liveErr: errors.New("connection refused")}, slog.New(slog.NewTextHandler(&logs, nil))))

	_, err := service.Live(t.Context())
	require.NoError(t, err)
	assert.Contains(t, logs.String(), "live Single Story switch unreadable")
	assert.Contains(t, logs.String(), "connection refused")
}

func TestLiveRowsKeepTheV1DateFilterAndTheCap(t *testing.T) {
	t.Parallel()

	live := liveOn()
	service := New(repository.New(writePbtc(t)), false, WithLive(live, nil))
	columns, _ := service.Columns(t.Context())
	state := model.Live{Enabled: true, HorizonTD: "2026-11-30"}

	span := model.Range{From: new("2026-12-01"), To: new("2026-12-01")}
	rows, err := service.Rows(t.Context(), model.PBTC, span, 500, columns, state)
	require.NoError(t, err)
	assert.Equal(t, []string{"2026-12-01 09:30:00 l2", "2026-12-01 09:30:00 l3"}, times(rows), "time[:10] string filter")
	assert.Equal(t, span, live.spans[0], "the span reaches the live read")

	rows, err = service.Rows(t.Context(), model.PBTC, model.Range{}, 3, columns, state)
	require.NoError(t, err)
	assert.Equal(t, []string{"2026-11-29 18:00:00 b0", "2026-11-30 16:59:00 b1", "2026-11-30 17:01:00 l1"}, times(rows),
		"the cap applies after the merge")
}

func TestALiveReadErrorIsReturnedWhileServing(t *testing.T) {
	t.Parallel()

	boom := errors.New("boom")
	live := liveOn()
	live.rowsErr = boom

	service := New(repository.New(writePbtc(t)), false, WithLive(live, nil))
	columns, _ := service.Columns(t.Context())

	_, err := service.Rows(t.Context(), model.PBTC, model.Range{}, 500, columns, live.live)
	assert.ErrorIs(t, err, boom, "serving is on: an answer without the live rows would hide them")
}

func TestAnUnreadableCSVTimeIsKept(t *testing.T) {
	t.Parallel()

	dir := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(dir, "pbtc_V5_maincrypto.csv"),
		[]byte("time,MC_id\nnot a time,odd\n2026-12-01 09:00:00,csv\n"), 0o600))

	service := New(repository.New(dir), false, WithLive(&fakeLive{}, nil))
	columns, _ := service.Columns(t.Context())

	rows, err := service.Rows(t.Context(), model.PBTC, model.Range{}, 500, columns, model.Live{Enabled: true, HorizonTD: "2026-11-30"})
	require.NoError(t, err)
	assert.Equal(t, []string{"not a time odd"}, times(rows), "nothing hide: a time without a trading day stays")
}

func TestTradingDayOfACSVTime(t *testing.T) {
	t.Parallel()

	for at, want := range map[string]string{
		"2026-11-30 16:59:59": "2026-11-30",
		"2026-11-30 17:00:00": "2026-12-01",
		"2026-12-31 23:59:00": "2027-01-01",
		"2026-11-30T17:00:00": "2026-12-01",
		"garbage":             "",
	} {
		assert.Equal(t, want, tradingDayOf(at), at)
	}
}
