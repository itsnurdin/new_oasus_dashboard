package dto

import "github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"

// HistoryResponse is one row of a chart under a winner. pips is 0 (an integer) when NULL, as v1 wrote it.
type HistoryResponse struct {
	Zone     *string         `json:"zone"`
	Time     *string         `json:"time"`
	Pips     any             `json:"pips"`
	AqNum    *response.Float `json:"aq_num"`
	AqType   *string         `json:"aq_type"`
	Action   *string         `json:"action"`
	Glossary []*string       `json:"glossary"`
}

// ChildResponse is one chart under a winner.
type ChildResponse struct {
	Pair    string            `json:"pair"`
	Status  string            `json:"status"`
	History []HistoryResponse `json:"history"`
}

// WinnerResponse is one winner of the legacy Type 1 view; domain is the row type, timestamp is HH:MM:SS UTC.
type WinnerResponse struct {
	ID          string          `json:"id"`
	Date        *string         `json:"date"`
	Timestamp   *string         `json:"timestamp"`
	Pair        string          `json:"pair"`
	StoryAction *string         `json:"story_action"`
	Domain      *string         `json:"domain"`
	Zone        *string         `json:"zone"`
	Status      *string         `json:"status"`
	Pips        any             `json:"pips"`
	Glossary    []*string       `json:"glossary"`
	Children    []ChildResponse `json:"children"`
}

// WinnersResponse is the body of GET /api/v1/sst/winners.
type WinnersResponse struct {
	Success      bool             `json:"success"`
	WinnersCount int              `json:"winners_count"`
	Data         []WinnerResponse `json:"data"`
}

// documentedPips documents the pips member of the winners view: a number, never null.
type documentedPips = float64

// WinnersDocumented is the OpenAPI shape of WinnersResponse (pips is a number; the Go type is any for the int 0).
type WinnersDocumented struct {
	Success      bool `json:"success"`
	WinnersCount int  `json:"winners_count"`
	Data         []struct {
		ID          string         `json:"id"`
		Date        *string        `json:"date"`
		Timestamp   *string        `json:"timestamp"`
		Pair        string         `json:"pair"`
		StoryAction *string        `json:"story_action"`
		Domain      *string        `json:"domain"`
		Zone        *string        `json:"zone"`
		Status      *string        `json:"status"`
		Pips        documentedPips `json:"pips"`
		Glossary    []*string      `json:"glossary"`
		Children    []struct {
			Pair    string `json:"pair"`
			Status  string `json:"status"`
			History []struct {
				Zone     *string         `json:"zone"`
				Time     *string         `json:"time"`
				Pips     documentedPips  `json:"pips"`
				AqNum    *response.Float `json:"aq_num"`
				AqType   *string         `json:"aq_type"`
				Action   *string         `json:"action"`
				Glossary []*string       `json:"glossary"`
			} `json:"history"`
		} `json:"children"`
	} `json:"data"`
}
