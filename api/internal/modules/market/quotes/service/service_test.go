package service

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

type stubRepository struct {
	calls []string
	err   error
}

func (s *stubRepository) Latest(_ context.Context, source model.Source, timezone model.Timezone, limit int) ([]postgres.Row, error) {
	s.calls = append(s.calls, string(source)+"@"+string(timezone))
	if limit != 100 {
		return nil, errors.New("v1 reads 100 rows per table")
	}

	return []postgres.Row{{{Name: "time", Value: "2026-11-26 08:21:00"}}}, s.err
}

func TestCryptoTestReadsTheForexTablesUnderCryptoNames(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	now := time.Date(2026, 11, 26, 8, 21, 0, 0, time.UTC)

	snapshot, err := New(repository, func() time.Time { return now }).CryptoTest(t.Context(), "Rio")
	require.NoError(t, err)

	assert.Equal(t, model.Rio, snapshot.Timezone)
	assert.Equal(t, 6, snapshot.Count)
	assert.Equal(t, now, snapshot.TakenAt)

	keys := make([]string, 0, len(snapshot.Series))
	for _, series := range snapshot.Series {
		keys = append(keys, series.Key)
	}

	assert.Equal(t, []string{"poly_ethusd", "poly_btcusd", "fx_ethusd", "fx_btcusd", "amarkets_ethusd", "amarkets_btcusd"}, keys)
	assert.Equal(t, "poly_eurusd@rio", repository.calls[0])
	assert.Equal(t, "metaq_eurusd@rio", repository.calls[2])
}

func TestCryptoTestServesTheCacheFor120Seconds(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	now := time.Date(2026, 11, 26, 8, 21, 0, 0, time.UTC)
	service := New(repository, func() time.Time { return now })

	_, err := service.CryptoTest(t.Context(), "newyork")
	require.NoError(t, err)
	_, err = service.CryptoTest(t.Context(), "newyork")
	require.NoError(t, err)
	assert.Len(t, repository.calls, 6, "second call within the TTL hits the cache")

	now = now.Add(120 * time.Second)
	_, err = service.CryptoTest(t.Context(), "newyork")
	require.NoError(t, err)
	assert.Len(t, repository.calls, 12)
}

func TestCryptoTestRejectsAnUnknownTimezone(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	_, err := New(repository, nil).CryptoTest(t.Context(), "utc")

	assert.Equal(t, apperror.KindMalformedRequest, apperror.KindOf(err))
	assert.Empty(t, repository.calls)
}

func TestCryptoTestDoesNotCacheAFailure(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{err: errors.New("down")}
	service := New(repository, nil)

	_, err := service.CryptoTest(t.Context(), "mexico")
	require.Error(t, err)
	_, err = service.CryptoTest(t.Context(), "mexico")
	require.Error(t, err)
	assert.Len(t, repository.calls, 2)
}
