// Package dto holds the pair v1 wire shapes and their mappers.
package dto

import (
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// HistoryInput is the path and query input of the history route.
type HistoryInput struct {
	PairName string
	Limit    *int `query:"limit" binding:"omitempty,min=1,max=1000" minimum:"1" maximum:"1000" default:"100" description:"Rows to return, newest first."`
}

// ListResponse is the body of GET /api/v1/pairs/list.
type ListResponse struct {
	Crypto []string `json:"crypto"`
	Forex  []string `json:"forex"`
}

// HistoryResponse is the body of GET /api/v1/pairs/{pair_name}/history.
type HistoryResponse struct {
	Pair      string            `json:"pair"`
	Data      []response.Object `json:"data"`
	Timestamp string            `json:"timestamp"`
	Count     int               `json:"count"`
}

// HistoryDocumented is the OpenAPI shape of HistoryResponse; a row has lower-cased column keys.
type HistoryDocumented struct {
	Pair      string           `json:"pair"`
	Data      []map[string]any `json:"data"`
	Timestamp string           `json:"timestamp"`
	Count     int              `json:"count"`
}

// ToListResponse maps the pair lists.
func ToListResponse(crypto, forex []model.Pair) ListResponse {
	return ListResponse{Crypto: names(crypto), Forex: names(forex)}
}

// ToHistoryResponse maps one pair history.
func ToHistoryResponse(history model.History) HistoryResponse {
	rows := make([]response.Object, 0, len(history.Rows))
	for _, row := range history.Rows {
		rows = append(rows, response.ResultObject(row))
	}

	return HistoryResponse{
		Pair: history.Pair, Data: rows, Timestamp: response.ISONaive(history.TakenAt.UTC()), Count: len(rows),
	}
}

func names(pairs []model.Pair) []string {
	result := make([]string, 0, len(pairs))
	for _, pair := range pairs {
		result = append(result, string(pair))
	}

	return result
}
