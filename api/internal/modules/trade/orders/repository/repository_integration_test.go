//go:build integration

package repository

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/pgtest"
)

// seed opens a throwaway schema and returns it with the reader over it. The two views of migration P3_036 are stood in
// by plain tables of the same column types, created later by createViews, so Installed can be asked before and after.
// Seeding writes only into the throwaway database; the code under test never does. The real views (their SQL and the
// state rules) are exercised by the hub test new_main_dashboard/backend/migrations/oasus/tests/test_oasus_p3_036_integration.py,
// which also pins the column list of the view that this module selects.
func seed(t *testing.T) (admin *gorm.DB, reader *Repository) {
	t.Helper()

	admin = pgtest.Open(t, "trade_it")

	return admin, New(admin)
}

func createViews(t *testing.T, admin *gorm.DB) {
	t.Helper()

	require.NoError(t, admin.Exec(`CREATE TABLE trade_orders (
		chart text NOT NULL, trading_day date NOT NULL, minute_et text, close_minute_et text, position_key text,
		open_idem_key text, close_idem_key text, mode text NOT NULL, inverted boolean NOT NULL, logged_side text,
		status text, close_status text, reason text, close_reason text, state text NOT NULL, close_source text,
		close_attempts integer NOT NULL DEFAULT 0, symbol text, ticket bigint,
		time_label text, time_utc text, time_et text, type text, volume numeric(12,4), price_open numeric(18,8),
		sl numeric(18,8), tp numeric(18,8), price_close_or_current numeric(18,8), swap numeric(18,8),
		commission numeric(18,8), profit numeric(18,8), fee numeric(18,8), comment text, close_type text,
		close_comment text, close_time_label text, close_time_utc text, close_time_et text, deal_ticket_open bigint,
		deal_ticket_close bigint, updated_at_et text, lot_unit numeric, margin numeric, equity numeric,
		margin_pct_equity numeric, equity_close numeric, account_margin_open numeric)`).Error)
	require.NoError(t, admin.Exec(`CREATE TABLE trade_switch (kill boolean, armed boolean, changed_at_et text)`).Error)
}

// addZone gives the stand-in table the zone column of migration P3_042 (chart then holds the base chart).
func addZone(t *testing.T, admin *gorm.DB) {
	t.Helper()

	require.NoError(t, admin.Exec(`ALTER TABLE trade_orders ADD COLUMN zone text NOT NULL DEFAULT 'Zone 1'`).Error)
}

type position struct {
	chart, day, minute, key, idem, state string
	price, profit                        *float64
}

func insert(t *testing.T, admin *gorm.DB, positions []position) {
	t.Helper()

	for _, entry := range positions {
		require.NoError(t, admin.Exec(`INSERT INTO trade_orders (chart, trading_day, minute_et, position_key, open_idem_key,
			mode, inverted, state, price_open, profit, swap, sl) VALUES (?, ?::date, ?, ?, ?, 'demo', false, ?, ?, ?, 0, 0)`,
			entry.chart, entry.day, entry.minute, entry.key, entry.idem, entry.state, entry.price, entry.profit).Error)
	}
}

func day(t *testing.T, value string) time.Time {
	t.Helper()

	parsed, err := time.Parse(time.DateOnly, value)
	require.NoError(t, err)

	return parsed
}

func TestInstalledFollowsTheViewsPerRequest(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)

	installed, err := reader.Installed(t.Context())
	require.NoError(t, err)
	assert.False(t, installed)

	createViews(t, admin)

	installed, err = reader.Installed(t.Context())
	require.NoError(t, err)
	assert.True(t, installed, "a later migration needs no restart")
}

func TestHasZoneColumnFollowsTheViewPerRequest(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)

	has, err := reader.HasZoneColumn(t.Context())
	require.NoError(t, err)
	assert.False(t, has, "a missing view has no zone column")

	createViews(t, admin)

	has, err = reader.HasZoneColumn(t.Context())
	require.NoError(t, err)
	assert.False(t, has, "the view of before P3_042")

	addZone(t, admin)

	has, err = reader.HasZoneColumn(t.Context())
	require.NoError(t, err)
	assert.True(t, has, "a later migration needs no restart")
}

// TestOrdersWithoutAZoneColumnAreZoneOneOrders: the API deployed before P3_042 reads every row as a Zone 1 order.
func TestOrdersWithoutAZoneColumnAreZoneOneOrders(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createViews(t, admin)
	insert(t, admin, []position{{chart: "aeth", day: "2026-12-17", minute: "2026-12-17 10:08", key: "FrA1-nMR", idem: "a1", state: "open"}})

	rows, err := reader.Orders(t.Context(), service.Query{From: day(t, "2026-12-17"), To: day(t, "2026-12-17"), Zone: "Zone 1", Limit: 10})
	require.NoError(t, err)
	require.Len(t, rows, 1)
	assert.Equal(t, "Zone 1", rows[0].Zone)
}

// TestOrdersFilterByZone: with the column the filter keeps one zone; the base chart filter works in both zones.
func TestOrdersFilterByZone(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createViews(t, admin)
	addZone(t, admin)
	insert(t, admin, []position{
		{chart: "peth", day: "2026-12-17", minute: "2026-12-17 01:10", key: "FrA1-nMR", idem: "z1", state: "open"},
		{chart: "peth", day: "2026-12-17", minute: "2026-12-16 23:40", key: "FrA1-nMR", idem: "z2", state: "open"},
		{chart: "aeth", day: "2026-12-17", minute: "2026-12-17 10:08", key: "FrA1-nMR", idem: "z3", state: "open"},
	})
	require.NoError(t, admin.Exec(`UPDATE trade_orders SET zone = 'Zone 2' WHERE open_idem_key = 'z2'`).Error)

	read := func(zone string, chart *string) []string {
		rows, err := reader.Orders(t.Context(), service.Query{
			From: day(t, "2026-12-17"), To: day(t, "2026-12-17"), Zone: zone, ZoneColumn: true, Chart: chart, Limit: 10,
		})
		require.NoError(t, err)

		var keys []string
		for _, row := range rows {
			assert.Equal(t, zone, row.Zone)

			keys = append(keys, *row.OpenIdemKey)
		}

		return keys
	}

	assert.Equal(t, []string{"z1", "z3"}, read("Zone 1", nil))
	assert.Equal(t, []string{"z2"}, read("Zone 2", nil))
	assert.Equal(t, []string{"z2"}, read("Zone 2", new("peth")))
	assert.Empty(t, read("Zone 2", new("aeth")))
}

func TestOrdersFilterOrderAndLimit(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createViews(t, admin)
	insert(t, admin, []position{
		{chart: "abtc", day: "2026-12-17", minute: "2026-12-17 12:41", key: "FrA1-cMR", idem: "c1", state: "closed", price: new(104210.5), profit: new(0.22)},
		{chart: "aeth", day: "2026-12-17", minute: "2026-12-17 10:08", key: "FrA1-nMR", idem: "a1", state: "closed", price: new(1477.08), profit: new(-0.31)},
		{chart: "aeth", day: "2026-12-17", minute: "2026-12-17 10:08", key: "FrA10-cMR", idem: "a2", state: "not_filled"},
		{chart: "aeth", day: "2026-12-18", minute: "2026-12-18 09:00", key: "FrA1-nMR", idem: "a3", state: "open", price: new(1500.0)},
		{chart: "aeth", day: "2026-12-10", minute: "2026-12-10 09:00", key: "FrA1-nMR", idem: "old", state: "closed"},
	})

	all, err := reader.Orders(t.Context(), service.Query{From: day(t, "2026-12-17"), To: day(t, "2026-12-18"), Limit: 10})
	require.NoError(t, err)
	require.Len(t, all, 4, "the day before the window is not read")

	var keys []string
	for _, order := range all {
		keys = append(keys, *order.OpenIdemKey)
	}

	assert.Equal(t, []string{"a1", "a2", "c1", "a3"}, keys, "minute ASC, chart, position key byte-wise: FrA1-nMR before FrA10-cMR whatever the database locale")
	assert.InDelta(t, 1477.08, *all[0].PriceOpen, 0)
	assert.InDelta(t, -0.31, *all[0].Profit, 0)
	assert.Nil(t, all[1].PriceOpen, "an unfilled intent keeps null, not 0")
	assert.Nil(t, all[1].Profit)
	assert.InDelta(t, 0.0, *all[0].SL, 0, "a stored 0 stays 0")
	assert.Equal(t, "2026-12-17", all[0].TradingDay)

	onlyAbtc, err := reader.Orders(t.Context(), service.Query{From: day(t, "2026-12-17"), To: day(t, "2026-12-18"), Chart: new("abtc"), Limit: 10})
	require.NoError(t, err)
	require.Len(t, onlyAbtc, 1)
	assert.Equal(t, "abtc", onlyAbtc[0].Chart)

	noDemoChart, err := reader.Orders(t.Context(), service.Query{From: day(t, "2026-12-17"), To: day(t, "2026-12-18"), Chart: new("peth"), Limit: 10})
	require.NoError(t, err)
	assert.Empty(t, noDemoChart)

	limited, err := reader.Orders(t.Context(), service.Query{From: day(t, "2026-12-17"), To: day(t, "2026-12-18"), Limit: 2})
	require.NoError(t, err)
	assert.Len(t, limited, 2)
}

// TestOrdersReadsTheBrokerSnapshotColumns: the six account columns are read as float8, a NULL stays nil and a stored 0
// stays 0.
func TestOrdersReadsTheBrokerSnapshotColumns(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createViews(t, admin)
	insert(t, admin, []position{
		{chart: "aeth", day: "2026-12-17", minute: "2026-12-17 10:08", key: "FrA1-nMR", idem: "s1", state: "closed"},
		{chart: "aeth", day: "2026-12-17", minute: "2026-12-17 10:09", key: "FrA2-nMR", idem: "s2", state: "open"},
	})
	require.NoError(t, admin.Exec(`UPDATE trade_orders SET lot_unit = 1, margin = 25.31, equity = 4963.5,
		margin_pct_equity = 0.51, equity_close = 4962.88, account_margin_open = 25.31 WHERE open_idem_key = 's1'`).Error)
	require.NoError(t, admin.Exec(`UPDATE trade_orders SET margin = 0 WHERE open_idem_key = 's2'`).Error)

	rows, err := reader.Orders(t.Context(), service.Query{From: day(t, "2026-12-17"), To: day(t, "2026-12-17"), Limit: 10})
	require.NoError(t, err)
	require.Len(t, rows, 2)

	assert.InDelta(t, 1.0, *rows[0].LotUnit, 0)
	assert.InDelta(t, 25.31, *rows[0].Margin, 0)
	assert.InDelta(t, 4963.5, *rows[0].Equity, 0)
	assert.InDelta(t, 0.51, *rows[0].MarginPctEquity, 0)
	assert.InDelta(t, 4962.88, *rows[0].EquityClose, 0)
	assert.InDelta(t, 25.31, *rows[0].AccountMarginOpen, 0)

	assert.Nil(t, rows[1].LotUnit, "NULL stays nil, not 0")
	assert.Nil(t, rows[1].Equity)
	assert.Nil(t, rows[1].EquityClose)
	assert.InDelta(t, 0.0, *rows[1].Margin, 0, "a stored 0 stays 0")
}

func TestSwitchReadsTheSingleRowAndNilWhenEmpty(t *testing.T) {
	t.Parallel()

	admin, reader := seed(t)
	createViews(t, admin)

	empty, err := reader.Switch(t.Context())
	require.NoError(t, err)
	assert.Nil(t, empty)

	require.NoError(t, admin.Exec(`INSERT INTO trade_switch VALUES (true, false, '2026-12-16T21:00:00-05:00')`).Error)

	state, err := reader.Switch(t.Context())
	require.NoError(t, err)
	require.NotNil(t, state)
	assert.True(t, state.Kill)
	assert.False(t, state.Armed)
	assert.Equal(t, "2026-12-16T21:00:00-05:00", state.ChangedAtET)
}
