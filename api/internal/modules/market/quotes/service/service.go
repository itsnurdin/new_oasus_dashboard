// Package service holds the crypto-test rules: the timezone check, the display-key mapping and the 120 s cache.
package service

import (
	"context"
	"slices"
	"strings"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/memcache"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

const (
	// rowsPerSeries is the v1 LIMIT 100 per table.
	rowsPerSeries = 100
	cacheTTL      = 120 * time.Second
	cachePrefix   = "crypto_test:"

	detailTimezone  = "Invalid timezone. Use: newyork, mexico, or rio"
	messageTimezone = "must be one of [newyork mexico rio]"
)

// display is the crypto-test mapping: forex tables shown under crypto display names, in v1 key order.
var display = []struct {
	key    string
	source model.Source
}{
	{"poly_ethusd", model.PolyEURUSD},
	{"poly_btcusd", model.PolyUSDCAD},
	{"fx_ethusd", model.MetaqEURUSD},
	{"fx_btcusd", model.MetaqUSDCAD},
	{"amarkets_ethusd", model.AmarketsEURUSD},
	{"amarkets_btcusd", model.AmarketsUSDCAD},
}

// Repository is the persistence the Service needs.
type Repository interface {
	// Latest reads the newest limit rows of source in timezone, newest first.
	Latest(ctx context.Context, source model.Source, timezone model.Timezone, limit int) ([]postgres.Row, error)
}

// Service serves the crypto-test snapshot.
type Service struct {
	repository Repository
	now        clock.Clock
	cache      *memcache.Cache[model.Snapshot]
}

// New returns a Service; a nil now reads the wall clock.
func New(repository Repository, now clock.Clock) *Service {
	now = clock.OrReal(now)

	return &Service{repository: repository, now: now, cache: memcache.New[model.Snapshot](cacheTTL, now)}
}

// ParseTimezone accepts newyork, mexico or rio in any letter case, as v1 lower-cased the path value.
func ParseTimezone(value string) (model.Timezone, error) {
	timezone := model.Timezone(strings.ToLower(value))
	if !slices.Contains(model.Timezones(), timezone) {
		return "", apperror.MalformedRequest(detailTimezone, apperror.Param("timezone", messageTimezone))
	}

	return timezone, nil
}

// CryptoTest returns the six series of timezone, served from the cache for 120 s like the FastAPI Redis key.
func (s *Service) CryptoTest(ctx context.Context, value string) (model.Snapshot, error) {
	timezone, err := ParseTimezone(value)
	if err != nil {
		return model.Snapshot{}, err
	}

	if cached, ok := s.cache.Get(cachePrefix + string(timezone)); ok {
		return cached, nil
	}

	snapshot := model.Snapshot{Timezone: timezone, Series: make([]model.Series, 0, len(display))}

	for _, entry := range display {
		rows, err := s.repository.Latest(ctx, entry.source, timezone, rowsPerSeries)
		if err != nil {
			return model.Snapshot{}, err
		}

		snapshot.Series = append(snapshot.Series, model.Series{Key: entry.key, Rows: rows})
		snapshot.Count += len(rows)
	}

	snapshot.TakenAt = s.now()
	s.cache.Set(cachePrefix+string(timezone), snapshot)

	return snapshot, nil
}
