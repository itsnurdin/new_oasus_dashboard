package service

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/repository"
)

// pethCSV is written newest first, like the reference poly-ETH output, with alias headers and a short row.
const pethCSV = "Time,crossnum,mr,TpPdLnum,TpPdLtime,MC_id,action,route,EntryType,ExitType,AQnum,aqgtatype,DomainName,B_state\n" +
	"2026-09-02 01:00:00, 3xn1stC ,2,C5,,id3,nothing,r,,,1.5,x,eGVA,s3\n" +
	"2026-09-01 17:05:00,1xn,1,,,id2,nothing,r,,,,,,s2\n" +
	"2026-08-31 22:17:00,1xn,1,,,id1,nothing,r\n" +
	",skipped,without,time\n"

func writeRows(t *testing.T) string {
	t.Helper()

	dir := t.TempDir()
	require.NoError(t, os.WriteFile(filepath.Join(dir, "peth_V5_maincrypto.csv"), []byte(pethCSV), 0o600))

	return dir
}

func TestRowsFilterSortAndStripLikeV1(t *testing.T) {
	t.Parallel()

	service := New(repository.New(writeRows(t)), false)
	columns, err := service.Columns(t.Context())
	require.NoError(t, err)
	assert.Len(t, columns, 13)

	rows, err := service.Rows(t.Context(), model.PETH, model.Range{From: new("2026-09-01"), To: new("2026-09-30")}, 500, columns, model.Live{})
	require.NoError(t, err)
	require.Len(t, rows, 2, "31 Aug 22:17 is outside the September filter; a row without time is skipped")

	assert.Equal(t, "2026-09-01 17:05:00", rows[0].Value("time"), "sorted oldest first")
	assert.Equal(t, "3xn1stC", rows[1].Value("crossnum"), "values are stripped")
	assert.Equal(t, "2", rows[1].Value("MR"), "alias mr feeds MR")
	assert.Equal(t, "x", rows[1].Value("AQGTAtype"), "alias aqgtatype feeds AQGTAtype")
	assert.Empty(t, rows[0].Value("DomainName"))
}

func TestRowsCapAfterSorting(t *testing.T) {
	t.Parallel()

	service := New(repository.New(writeRows(t)), false)
	columns, _ := service.Columns(t.Context())

	rows, err := service.Rows(t.Context(), model.PETH, model.Range{}, 1, columns, model.Live{})
	require.NoError(t, err)
	require.Len(t, rows, 1)
	assert.Equal(t, "2026-08-31 22:17:00", rows[0].Value("time"), "the cap keeps the start of the range")
	assert.Empty(t, rows[0].Value("ExitType"), "a short row yields empty values")
}

func TestAllColumnsAppendsTheOtherCSVColumns(t *testing.T) {
	t.Parallel()

	service := New(repository.New(writeRows(t)), true)
	columns, err := service.Columns(t.Context())
	require.NoError(t, err)

	assert.Equal(t, []string{"Time", "mr", "aqgtatype", "B_state"}, columns[13:])
}

func TestMissingFolderOrFileAnswersEmpty(t *testing.T) {
	t.Parallel()

	for _, dir := range []string{"", filepath.Join(t.TempDir(), "absent")} {
		service := New(repository.New(dir), true)

		columns, err := service.Columns(t.Context())
		require.NoError(t, err)
		assert.Len(t, columns, 13)

		rows, err := service.Rows(t.Context(), model.AETH, model.Range{}, 500, columns, model.Live{})
		require.NoError(t, err)
		assert.NotNil(t, rows)
		assert.Empty(t, rows)
	}
}

func TestTheCacheFollowsTheFileModificationTime(t *testing.T) {
	t.Parallel()

	dir := writeRows(t)
	reader := repository.New(dir)
	service := New(reader, false)
	columns, _ := service.Columns(t.Context())

	first, err := service.Rows(t.Context(), model.PETH, model.Range{}, 500, columns, model.Live{})
	require.NoError(t, err)
	require.Len(t, first, 3)

	path := filepath.Join(dir, "peth_V5_maincrypto.csv")
	require.NoError(t, os.WriteFile(path, []byte(pethCSV+"2026-09-03 01:00:00,4xn,1,,,id4,nothing,r\n"), 0o600))

	later := time.Now().Add(time.Minute)
	require.NoError(t, os.Chtimes(path, later, later))

	second, err := service.Rows(t.Context(), model.PETH, model.Range{}, 500, columns, model.Live{})
	require.NoError(t, err)
	assert.Len(t, second, 4)
}

func TestParseChart(t *testing.T) {
	t.Parallel()

	chart, err := ParseChart("fxbtc")
	require.NoError(t, err)
	assert.Equal(t, model.FXBTC, chart)

	_, err = ParseChart("FXBTC")
	assert.Equal(t, apperror.KindNotFound, apperror.KindOf(err), "v1 matched the key exactly")

	_, err = ParseChart("../etc/passwd")
	require.Error(t, err)
	assert.Contains(t, err.Error(), "Valid: ['aeth', 'abtc', 'peth', 'pbtc', 'fxeth', 'fxbtc']")
}

func TestReadHonoursACancelledContext(t *testing.T) {
	t.Parallel()

	ctx, cancel := context.WithCancel(t.Context())
	cancel()

	_, err := repository.New(writeRows(t)).Read(ctx, model.PETH)
	require.ErrorIs(t, err, context.Canceled)
}
