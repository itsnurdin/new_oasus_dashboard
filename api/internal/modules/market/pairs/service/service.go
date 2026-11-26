// Package service holds the pair history rules: the case-insensitive pair lookup, the 1..1000 limit and the cache.
package service

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/memcache"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

const (
	// DefaultLimit is the v1 Query default of limit.
	DefaultLimit = 100
	// MaxLimit is the v1 Query le bound of limit (dto binding enforces it).
	MaxLimit = 1000

	cacheTTL = 120 * time.Second
)

// Repository is the persistence the Service needs.
type Repository interface {
	// Known reports whether pair has a result table.
	Known(pair model.Pair) bool
	// Latest reads the newest limit rows of pair.
	Latest(ctx context.Context, pair model.Pair, limit int) ([]postgres.Row, error)
}

// Service serves the pair views.
type Service struct {
	repository Repository
	now        clock.Clock
	cache      *memcache.Cache[model.History]
}

// New returns a Service; a nil now reads the wall clock.
func New(repository Repository, now clock.Clock) *Service {
	now = clock.OrReal(now)

	return &Service{repository: repository, now: now, cache: memcache.New[model.History](cacheTTL, now)}
}

// List returns the crypto and forex pair names.
func (s *Service) List() (crypto, forex []model.Pair) {
	return model.CryptoPairs, model.ForexPairs
}

// History returns the newest limit rows of name. The lookup lower-cases name, the answer echoes it as sent, and an
// unknown pair is 400 "Invalid pair name: <name>", as in v1. Answers are cached 120 s (v1 key pair:{name}:{limit}).
func (s *Service) History(ctx context.Context, name string, limit int) (model.History, error) {
	pair := model.Pair(strings.ToLower(name))
	if !s.repository.Known(pair) {
		return model.History{}, apperror.MalformedRequest("Invalid pair name: "+name,
			apperror.Param("pair_name", "is not a known pair"))
	}

	key := "pair:" + name + ":" + strconv.Itoa(limit)
	if cached, ok := s.cache.Get(key); ok {
		return cached, nil
	}

	rows, err := s.repository.Latest(ctx, pair, limit)
	if err != nil {
		return model.History{}, err
	}

	history := model.History{Pair: name, Rows: rows, TakenAt: s.now()}
	s.cache.Set(key, history)

	return history, nil
}
