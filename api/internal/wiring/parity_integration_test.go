//go:build integration

package wiring

import (
	"cmp"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"strconv"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/api"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/config"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// fixturesDir holds the golden v1 bodies captured read-only from the FastAPI (scripts/capture-fixtures.mjs).
const fixturesDir = "../../../contracts/fixtures/v1"

type fixtureIndex struct {
	Entries []struct {
		File          string `json:"file"`
		Request       string `json:"request"`
		Status        int    `json:"status"`
		Volatile      bool   `json:"volatile"`
		ExpectFailure bool   `json:"expectFailure"`
	} `json:"entries"`
}

// TestV1ParityAgainstGoldenFixtures replays every stable 200 fixture against the Go API and compares the parsed bodies
// (the fixtures are re-serialised, so 3.0 reads as 3; values, key sets and array order must match).
//
// It needs a Postgres holding a copy of sst and the *_result tables (never the VM): OASUS_POSTGRES__HOST/PORT/NAME/
// USER/PASSWORD, and a database NAME containing "test". OASUS_PIPELINE__ROWS_DIR points at the same six CSV files the
// fixtures were captured from. Run: go test -tags=integration -run Parity ./internal/wiring/.
func TestV1ParityAgainstGoldenFixtures(t *testing.T) {
	t.Parallel()

	raw, err := os.ReadFile(filepath.Join(fixturesDir, "INDEX.json"))
	if os.IsNotExist(err) {
		t.Skip("contracts/fixtures/v1/INDEX.json is not captured yet")
	}

	require.NoError(t, err)

	var index fixtureIndex
	require.NoError(t, json.Unmarshal(raw, &index))

	handler := parityEngine(t)

	for _, entry := range index.Entries {
		if entry.Volatile || entry.ExpectFailure || entry.Status != http.StatusOK {
			continue
		}

		t.Run(entry.File, func(t *testing.T) {
			t.Parallel()

			want, err := os.ReadFile(filepath.Join(fixturesDir, filepath.FromSlash(entry.File)))
			require.NoError(t, err)

			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, httptest.NewRequestWithContext(t.Context(), http.MethodGet, entry.Request, nil))
			require.Equal(t, http.StatusOK, recorder.Code, recorder.Body.String())

			var expected, actual any
			require.NoError(t, json.Unmarshal(want, &expected))
			require.NoError(t, json.Unmarshal(recorder.Body.Bytes(), &actual))

			if !reflect.DeepEqual(expected, actual) {
				t.Errorf("%s differs from the FastAPI fixture", entry.Request)
			}
		})
	}
}

func parityEngine(t *testing.T) http.Handler {
	t.Helper()

	name := os.Getenv("OASUS_POSTGRES__NAME")
	if os.Getenv("OASUS_POSTGRES__HOST") == "" || !strings.Contains(name, "test") {
		t.Skip("set OASUS_POSTGRES__* to a throwaway database whose name contains \"test\"")
	}

	port, err := strconv.ParseUint(cmp.Or(os.Getenv("OASUS_POSTGRES__PORT"), "5432"), 10, 16)
	require.NoError(t, err)

	settings := config.Postgres{
		Host: os.Getenv("OASUS_POSTGRES__HOST"), Port: uint16(port), Name: name, User: os.Getenv("OASUS_POSTGRES__USER"),
		Password: config.Secret(os.Getenv("OASUS_POSTGRES__PASSWORD")), Schema: "public", SSLMode: "disable",
	}

	database, err := postgres.Open(postgres.Config{DSN: settings.DSN()})
	require.NoError(t, err)
	t.Cleanup(func() { _ = database.Close() })
	require.NoError(t, database.Ping(t.Context()))
	require.NoError(t, RegisterValidators())

	app := New(Config{
		Logger: slog.New(slog.DiscardHandler), Database: database.DB(), RowsDir: os.Getenv("OASUS_PIPELINE__ROWS_DIR"),
	})

	engine, err := api.New(api.Deps{Logger: slog.New(slog.DiscardHandler)}, app.Routes)
	require.NoError(t, err)

	return engine
}
