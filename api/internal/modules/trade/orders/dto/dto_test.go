package dto

import (
	"encoding/json"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
)

func TestToRequestCarriesEveryParameter(t *testing.T) {
	t.Parallel()

	input := Input{From: "2026-12-01", To: "2026-12-17", Chart: new("abtc"), Limit: new(25)}

	assert.Equal(t, service.Request{From: "2026-12-01", To: "2026-12-17", Chart: new("abtc"), Limit: new(25)}, input.ToRequest())
}

func TestToRequestCarriesTheZone(t *testing.T) {
	t.Parallel()

	input := Input{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 2")}

	assert.Equal(t, service.Request{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 2")}, input.ToRequest())
}

// TestToResponseCarriesTheZoneAsTheLastKey: every order answers its zone under the contract name.
func TestToResponseCarriesTheZoneAsTheLastKey(t *testing.T) {
	t.Parallel()

	response := ToResponse(model.List{Orders: []model.Order{{Chart: "peth", Zone: "Zone 2"}, {Chart: "aeth", Zone: "Zone 1"}}})

	encoded, err := json.Marshal(response.Data)
	require.NoError(t, err)

	assert.Contains(t, string(encoded), `"account_margin_open":null,"zone":"Zone 2"}`)
	assert.Contains(t, string(encoded), `"account_margin_open":null,"zone":"Zone 1"}`)
}

func TestToResponseMapsTheMetaAndKeepsNullsNull(t *testing.T) {
	t.Parallel()

	eastern, err := time.LoadLocation("America/New_York")
	require.NoError(t, err)

	response := ToResponse(model.List{
		Orders:    []model.Order{{Chart: "aeth", TradingDay: "2026-12-17", Mode: "demo", State: "not_filled", Ticket: new(int64(0)), Swap: new(0.0)}},
		Truncated: true, From: time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC), To: time.Date(2026, 12, 17, 0, 0, 0, 0, time.UTC),
		Chart: new("aeth"), AsOf: time.Date(2026, 12, 17, 18, 30, 0, 0, eastern),
		Switch: &model.Switch{Kill: true, ChangedAtET: "2026-12-16T21:00:00-05:00"},
	})

	assert.Equal(t, MetaResponse{
		Total: 1, Truncated: true, From: "2026-12-16", To: "2026-12-17", Chart: new("aeth"), AsOfET: "2026-12-17T18:30:00-05:00",
		Switch: &SwitchResponse{Kill: true, Armed: false, ChangedAtET: "2026-12-16T21:00:00-05:00"},
	}, response.Meta)

	encoded, err := json.Marshal(response.Data[0])
	require.NoError(t, err)

	var fields map[string]any
	require.NoError(t, json.Unmarshal(encoded, &fields))

	assert.Nil(t, fields["volume"], "an unknown number is null, not 0")
	assert.InDelta(t, 0.0, fields["swap"], 0, "a recorded zero stays 0")
	assert.Contains(t, fields, "close_time_label", "every key is always present")
}

// TestToResponseCarriesTheBrokerSnapshotColumns: the six account columns of the broker snapshot reach the wire under
// their contract names; an unknown one is null (never 0).
func TestToResponseCarriesTheBrokerSnapshotColumns(t *testing.T) {
	t.Parallel()

	recorded := model.Order{
		Chart: "aeth", Mode: "demo", State: "open", LotUnit: new(1.0), Margin: new(25.31), Equity: new(4963.5),
		MarginPctEquity: new(0.51), AccountMarginOpen: new(25.31),
	}
	unknown := model.Order{Chart: "abtc", Mode: "demo", State: "not_filled"}

	response := ToResponse(model.List{Orders: []model.Order{recorded, unknown}})

	encode := func(order OrderResponse) map[string]any {
		encoded, err := json.Marshal(order)
		require.NoError(t, err)

		var fields map[string]any
		require.NoError(t, json.Unmarshal(encoded, &fields))

		return fields
	}

	first := encode(response.Data[0])
	assert.InDelta(t, 1.0, first["lot_unit"], 0)
	assert.InDelta(t, 25.31, first["margin"], 0)
	assert.InDelta(t, 4963.5, first["equity"], 0)
	assert.InDelta(t, 0.51, first["margin_pct_equity"], 0)
	assert.InDelta(t, 25.31, first["account_margin_open"], 0)
	assert.Contains(t, first, "equity_close", "every key is always present")
	assert.Nil(t, first["equity_close"], "no proven exit yet: null, not 0")

	second := encode(response.Data[1])
	for _, key := range []string{"lot_unit", "margin", "equity", "margin_pct_equity", "equity_close", "account_margin_open"} {
		assert.Contains(t, second, key)
		assert.Nil(t, second[key], key)
	}
}

func TestToResponseOfNothingIsAnEmptyArrayAndNoSwitch(t *testing.T) {
	t.Parallel()

	response := ToResponse(model.List{AsOf: time.Date(2026, 12, 17, 18, 30, 0, 0, time.UTC)})

	assert.NotNil(t, response.Data)
	assert.Empty(t, response.Data)
	assert.Nil(t, response.Meta.Switch)
	assert.Nil(t, response.Meta.Chart)
	assert.Equal(t, 0, response.Meta.Total)
}
