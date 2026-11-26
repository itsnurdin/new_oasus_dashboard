package service

import (
	"context"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

type stubRepository struct {
	read []model.Pair
}

func (s *stubRepository) Known(pair model.Pair) bool { return pair == "poly-ethusd" }

func (s *stubRepository) Latest(_ context.Context, pair model.Pair, _ int) ([]postgres.Row, error) {
	s.read = append(s.read, pair)

	return []postgres.Row{}, nil
}

func TestHistoryLooksUpLowerCaseAndEchoesTheName(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	now := time.Date(2026, 11, 26, 8, 21, 0, 0, time.UTC)

	history, err := New(repository, func() time.Time { return now }).History(t.Context(), "POLY-ethusd", 20)
	require.NoError(t, err)

	assert.Equal(t, "POLY-ethusd", history.Pair)
	assert.Equal(t, []model.Pair{"poly-ethusd"}, repository.read)
	assert.Equal(t, now, history.TakenAt)
}

func TestHistoryRejectsAnUnknownPair(t *testing.T) {
	t.Parallel()

	_, err := New(&stubRepository{}, nil).History(t.Context(), "not-a-pair", 20)

	assert.Equal(t, apperror.KindMalformedRequest, apperror.KindOf(err))
	assert.Contains(t, err.Error(), "Invalid pair name: not-a-pair")
}

func TestHistoryIsCachedPerNameAndLimit(t *testing.T) {
	t.Parallel()

	repository := &stubRepository{}
	service := New(repository, nil)

	for range 2 {
		_, err := service.History(t.Context(), "poly-ethusd", 20)
		require.NoError(t, err)
	}

	_, err := service.History(t.Context(), "poly-ethusd", 21)
	require.NoError(t, err)

	assert.Len(t, repository.read, 2)
}

func TestListKeepsTheV1Order(t *testing.T) {
	t.Parallel()

	crypto, forex := New(&stubRepository{}, nil).List()
	assert.Equal(t, model.Pair("amarkets-btcusd"), crypto[0])
	assert.Equal(t, model.Pair("poly-usdcad"), forex[5])
}
