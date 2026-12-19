// Package dto holds the Pipeline Data v1 wire shapes and their mappers.
package dto

import (
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/pipeline/rows/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// RangeQuery is the query of both pipeline routes. date_from/date_to compare against time[:10] as strings.
type RangeQuery struct {
	DateFrom *string `query:"date_from" binding:"omitempty,max=32" description:"Start date YYYY-MM-DD (inclusive, string compare on time[:10])."`
	DateTo   *string `query:"date_to" binding:"omitempty,max=32" description:"End date YYYY-MM-DD (inclusive)."`
	Zone     string  `query:"zone" binding:"max=200" description:"Zone name, exact text (no trim, no case folding), at most 200 characters. Missing, empty or 'Zone 1' is the default path, byte-identical to a request without zone. Any other value reads the zone-keyed Single Story rows with the same envelope; a zone without rows answers empty data, never Zone 1 rows."`
	Limit    *int    `query:"limit" binding:"omitempty,min=1,max=5000" minimum:"1" maximum:"5000" default:"500" description:"Rows per chart after the time ASC sort."`
}

// ChartInput is the input of the per-chart route: the {pair} path value and the range query.
type ChartInput struct {
	RangeQuery

	Chart string
}

// AllResponse is the body of GET /api/v1/pipeline/all.
type AllResponse struct {
	Data     response.Object `json:"data"`
	Pairs    []string        `json:"pairs"`
	Columns  []string        `json:"columns"`
	DateFrom *string         `json:"date_from"`
	DateTo   *string         `json:"date_to"`
	Total    int             `json:"total"`
}

// ChartResponse is the body of GET /api/v1/pipeline/{pair}.
type ChartResponse struct {
	Pair     string            `json:"pair"`
	Data     []response.Object `json:"data"`
	Columns  []string          `json:"columns"`
	DateFrom *string           `json:"date_from"`
	DateTo   *string           `json:"date_to"`
	Count    int               `json:"count"`
}

// csvRow documents one row: the columns list names its keys; every value is a string.
type csvRow map[string]string

// AllDocumented is the OpenAPI shape of AllResponse.
type AllDocumented struct {
	Data struct {
		AETH  []csvRow `json:"aeth"`
		ABTC  []csvRow `json:"abtc"`
		PETH  []csvRow `json:"peth"`
		PBTC  []csvRow `json:"pbtc"`
		FXETH []csvRow `json:"fxeth"`
		FXBTC []csvRow `json:"fxbtc"`
	} `json:"data"`
	Pairs    []string `json:"pairs"`
	Columns  []string `json:"columns"`
	DateFrom *string  `json:"date_from"`
	DateTo   *string  `json:"date_to"`
	Total    int      `json:"total"`
}

// ChartDocumented is the OpenAPI shape of ChartResponse.
type ChartDocumented struct {
	Pair     string   `json:"pair"`
	Data     []csvRow `json:"data"`
	Columns  []string `json:"columns"`
	DateFrom *string  `json:"date_from"`
	DateTo   *string  `json:"date_to"`
	Count    int      `json:"count"`
}

// ToRange maps the query onto the service range.
func ToRange(query RangeQuery) model.Range {
	return model.Range{From: query.DateFrom, To: query.DateTo}
}

// ToObjects maps rows onto ordered objects.
func ToObjects(rows []model.Row) []response.Object {
	objects := make([]response.Object, 0, len(rows))

	for _, row := range rows {
		object := make(response.Object, 0, len(row.Columns))
		for index, column := range row.Columns {
			object = append(object, response.Member{Key: column, Value: row.Values[index]})
		}

		objects = append(objects, object)
	}

	return objects
}
