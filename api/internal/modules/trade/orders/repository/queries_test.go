package repository

import (
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
)

func TestBuildOrdersBindsEveryValueAsAParameter(t *testing.T) {
	t.Parallel()

	from := time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC)
	to := time.Date(2026, 12, 17, 0, 0, 0, 0, time.UTC)

	statement, args := buildOrders(service.Query{From: from, To: to, Chart: new("aeth'; --"), Limit: 1001})

	assert.NotContains(t, statement, "aeth", "the chart never enters the SQL text")
	assert.Contains(t, statement, "WHERE trading_day BETWEEN ?::date AND ?::date\n\tAND chart = ?\nORDER BY")
	assert.Equal(t, []any{from, to, "aeth'; --", 1001}, args)
	assert.True(t, strings.HasSuffix(statement, "\nLIMIT ?"))
}

func TestBuildOrdersFiltersTheZoneAsABoundParameterWhenTheColumnExists(t *testing.T) {
	t.Parallel()

	from := time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC)

	statement, args := buildOrders(service.Query{From: from, To: from, Zone: "Zone 2", ZoneColumn: true, Chart: new("peth"), Limit: 7})

	assert.NotContains(t, statement, "Zone 2", "the zone never enters the SQL text")
	assert.Contains(t, statement, "WHERE trading_day BETWEEN ?::date AND ?::date\n\tAND zone = ?\n\tAND chart = ?\nORDER BY")
	assert.Equal(t, []any{from, from, "Zone 2", "peth", 7}, args)
	assert.Contains(t, statement, "\n\tzone\nFROM trade_orders\n", "zone is the last selected column")
}

// TestBuildOrdersWithoutAZoneColumnStaysTheZoneOneRead: before the view has its zone column the statement is the one of
// before (no zone filter, same arguments) and the answer carries the constant 'Zone 1'.
func TestBuildOrdersWithoutAZoneColumnStaysTheZoneOneRead(t *testing.T) {
	t.Parallel()

	statement, args := buildOrders(service.Query{Zone: "Zone 1", ZoneColumn: false, Limit: 5})

	assert.NotContains(t, statement, "zone = ?")
	assert.Contains(t, statement, "'Zone 1'::text AS zone\nFROM trade_orders\n")
	assert.Len(t, args, 3)
}

func TestBuildOrdersWithoutAChartHasNoChartFilter(t *testing.T) {
	t.Parallel()

	statement, args := buildOrders(service.Query{Limit: 5})

	assert.NotContains(t, statement, "chart = ?")
	assert.Len(t, args, 3)
	assert.Equal(t, 5, args[2])
}

// TestBuildOrdersKeepsTheDocumentedOrder: every text term of the order is byte-wise, so the order never depends on the
// database locale ('FrA1-nMR' sorts before 'FrA10-cMR').
func TestBuildOrdersKeepsTheDocumentedOrder(t *testing.T) {
	t.Parallel()

	statement, _ := buildOrders(service.Query{})

	assert.Contains(t, statement, "ORDER BY coalesce(minute_et, close_minute_et) COLLATE \"C\" ASC, chart COLLATE \"C\" ASC,\n"+
		"\tposition_key COLLATE \"C\" ASC NULLS LAST, coalesce(open_idem_key, close_idem_key) COLLATE \"C\" ASC\nLIMIT ?")
}

func TestStatementsReadOnlyTheTwoViewsAndNeverAWriteOrALedgerTable(t *testing.T) {
	t.Parallel()

	withChart, _ := buildOrders(service.Query{Chart: new("aeth")})
	withoutChart, _ := buildOrders(service.Query{})

	withZone, _ := buildOrders(service.Query{Zone: "Zone 2", ZoneColumn: true})

	for _, statement := range []string{sqlInstalled, sqlZoneColumn, withChart, withoutChart, withZone, sqlSwitch} {
		upper := strings.ToUpper(statement)
		assert.True(t, strings.HasPrefix(upper, "SELECT "), statement)

		for _, write := range []string{"INSERT ", "UPDATE ", "DELETE ", "DROP ", "TRUNCATE ", "ALTER ", "CREATE ", "GRANT "} {
			assert.NotContains(t, upper, write)
		}

		for _, ledger := range []string{"TRADE_INTENT", "TRADE_EXEC", "TRADE_CONTROL"} {
			assert.NotContains(t, upper, ledger, "the API reads the views, never the ledger tables")
		}
	}

	assert.Contains(t, withoutChart, "\nFROM trade_orders\n")
	assert.Contains(t, sqlSwitch, "FROM trade_switch")
	assert.Contains(t, sqlInstalled, "to_regclass('trade_orders')")
	assert.Contains(t, sqlInstalled, "to_regclass('trade_switch')")
}

func TestOrdersSelectsEveryContractKeyOnce(t *testing.T) {
	t.Parallel()

	keys := []string{
		"chart", "trading_day", "minute_et", "close_minute_et", "position_key", "open_idem_key", "close_idem_key", "mode",
		"inverted", "logged_side", "status", "close_status", "reason", "close_reason", "state", "close_source", "close_attempts", "symbol", "ticket", "time_label",
		"time_utc", "time_et", "type", "volume", "price_open", "sl", "tp", "price_close_or_current", "swap", "commission",
		"profit", "fee", "comment", "close_type", "close_comment", "close_time_label", "close_time_utc", "close_time_et",
		"deal_ticket_open", "deal_ticket_close", "updated_at_et",
		"lot_unit", "margin", "equity", "margin_pct_equity", "equity_close", "account_margin_open", "zone",
	}

	for _, zoneColumn := range []bool{true, false} {
		assert.Equal(t, keys, selectedColumns(t, zoneColumn), "zoneColumn=%v", zoneColumn)
	}
}

// selectedColumns lists the output names of the orders SELECT, in order.
func selectedColumns(t *testing.T, zoneColumn bool) []string {
	t.Helper()

	statement, _ := buildOrders(service.Query{ZoneColumn: zoneColumn})

	head, _, found := strings.Cut(statement, "\nFROM trade_orders")
	require.True(t, found)

	head = strings.ReplaceAll(head, ", 'YYYY-MM-DD')", ")")

	var columns []string

	for line := range strings.SplitSeq(strings.TrimPrefix(head, "SELECT "), ",") {
		name := strings.TrimSpace(line)
		if _, alias, found := strings.Cut(name, " AS "); found {
			name = alias
		}

		columns = append(columns, name)
	}

	return columns
}
