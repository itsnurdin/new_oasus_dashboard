// Package model names the result tables the quotes module may read: a timezone variant and a source table, both
// closed enums, so a table name is never built from request text.
package model

import (
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

// Timezone is one table variant: newyork is the base table, mexico adds _utcmin6, rio adds _utcmin3.
type Timezone string

// The timezones v1 accepts.
const (
	NewYork Timezone = "newyork"
	Mexico  Timezone = "mexico"
	Rio     Timezone = "rio"
)

// Timezones lists the accepted timezones in v1 order.
func Timezones() []Timezone { return []Timezone{NewYork, Mexico, Rio} }

// Source is one base result table, written by the VM container crypto_live (not by this API).
type Source string

// The forex sources the crypto-test view reads (FastAPI config.get_crypto_test_tables).
const (
	PolyEURUSD     Source = "poly_eurusd"
	PolyUSDCAD     Source = "poly_usdcad"
	MetaqEURUSD    Source = "metaq_eurusd"
	MetaqUSDCAD    Source = "metaq_usdcad"
	AmarketsEURUSD Source = "amarkets_eurusd"
	AmarketsUSDCAD Source = "amarkets_usdcad"
)

// Series is one display key of the snapshot with its newest rows.
type Series struct {
	Key  string
	Rows []postgres.Row
}

// Snapshot is the crypto-test answer: the six series in display order.
type Snapshot struct {
	Series   []Series
	Timezone Timezone
	TakenAt  time.Time
	Count    int
}
