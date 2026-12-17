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

func TestToResponseOfNothingIsAnEmptyArrayAndNoSwitch(t *testing.T) {
	t.Parallel()

	response := ToResponse(model.List{AsOf: time.Date(2026, 12, 17, 18, 30, 0, 0, time.UTC)})

	assert.NotNil(t, response.Data)
	assert.Empty(t, response.Data)
	assert.Nil(t, response.Meta.Switch)
	assert.Nil(t, response.Meta.Chart)
	assert.Equal(t, 0, response.Meta.Total)
}
