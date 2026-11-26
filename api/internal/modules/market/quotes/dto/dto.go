// Package dto holds the crypto-test v1 wire shapes and their mappers.
package dto

import (
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// TimezoneInput is the path input; the route table documents {timezone} from the Gin path.
type TimezoneInput struct {
	Timezone string
}

// SnapshotResponse is the body of GET /api/v1/crypto-test/{timezone}. timestamp is naive UTC, as v1
// datetime.now().isoformat() wrote it in a UTC container.
type SnapshotResponse struct {
	Data      response.Object `json:"data"`
	Timezone  string          `json:"timezone"`
	Timestamp string          `json:"timestamp"`
	Count     int             `json:"count"`
}

// resultRow documents one result row: lower-cased column names (time, crossnum, mr, mc_id, entrytype, exittype, aqnum,
// aqgtatype, action, route, tppdlnum, tppdltime).
type resultRow map[string]any

// SnapshotDocumented is the OpenAPI shape of SnapshotResponse.
type SnapshotDocumented struct {
	Data struct {
		PolyETHUSD     []resultRow `json:"poly_ethusd"`
		PolyBTCUSD     []resultRow `json:"poly_btcusd"`
		FxETHUSD       []resultRow `json:"fx_ethusd"`
		FxBTCUSD       []resultRow `json:"fx_btcusd"`
		AmarketsETHUSD []resultRow `json:"amarkets_ethusd"`
		AmarketsBTCUSD []resultRow `json:"amarkets_btcusd"`
	} `json:"data"`
	Timezone  string `json:"timezone"`
	Timestamp string `json:"timestamp"`
	Count     int    `json:"count"`
}

// ToSnapshotResponse maps the snapshot, keeping the display-key order.
func ToSnapshotResponse(snapshot model.Snapshot) SnapshotResponse {
	data := make(response.Object, 0, len(snapshot.Series))

	for _, series := range snapshot.Series {
		rows := make([]response.Object, 0, len(series.Rows))
		for _, row := range series.Rows {
			rows = append(rows, response.ResultObject(row))
		}

		data = append(data, response.Member{Key: series.Key, Value: rows})
	}

	return SnapshotResponse{
		Data:      data,
		Timezone:  string(snapshot.Timezone),
		Timestamp: response.ISONaive(snapshot.TakenAt.UTC()),
		Count:     snapshot.Count,
	}
}
