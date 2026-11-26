package handler

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/pairs/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

type stubService struct {
	limit int
}

func (s *stubService) List() (crypto, forex []model.Pair) { return model.CryptoPairs, model.ForexPairs }

func (s *stubService) History(_ context.Context, name string, limit int) (model.History, error) {
	s.limit = limit
	if name != "poly-ethusd" {
		return model.History{}, apperror.MalformedRequest("Invalid pair name: " + name)
	}

	return model.History{
		Pair: name, Rows: []postgres.Row{{{Name: "time", Value: "2026-11-26 08:21:00"}}},
		TakenAt: time.Date(2026, 11, 26, 8, 21, 0, 0, time.UTC),
	}, nil
}

func router(t *testing.T, stub *stubService) *gin.Engine {
	t.Helper()

	engine, group := handlertest.NewRouter(t)
	New(stub).RegisterRoutes(group)

	return engine
}

func TestListWritesTheV1Body(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v1/pairs/list")
	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"crypto":["amarkets-btcusd","amarkets-ethusd","poly-btcusd","poly-ethusd","fx-btcusd","fx-ethusd"],`+
		`"forex":["amarkets-eurusd","amarkets-usdcad","metaq-eurusd","metaq-usdcad","poly-eurusd","poly-usdcad"]}`, string(result.Body))
}

func TestHistoryDefaultsTheLimitTo100(t *testing.T) {
	t.Parallel()

	stub := &stubService{}
	result := handlertest.Get(t, router(t, stub), "/api/v1/pairs/poly-ethusd/history")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, 100, stub.limit)
	assert.Equal(t, `{"pair":"poly-ethusd","data":[{"time":"2026-11-26 08:21:00"}],"timestamp":"2026-11-26T08:21:00","count":1}`,
		string(result.Body))
}

func TestHistoryRejects(t *testing.T) {
	t.Parallel()

	tests := []struct {
		target string
		status int
	}{
		{"/api/v1/pairs/not-a-pair/history", http.StatusBadRequest},
		{"/api/v1/pairs/poly-ethusd/history?limit=0", http.StatusUnprocessableEntity},
		{"/api/v1/pairs/poly-ethusd/history?limit=1001", http.StatusUnprocessableEntity},
		{"/api/v1/pairs/poly-ethusd/history?limit=x", http.StatusBadRequest},
	}

	for _, test := range tests {
		result := handlertest.Get(t, router(t, &stubService{}), test.target)
		assert.Equal(t, test.status, result.Status, test.target)
		handlertest.DecodeProblem(t, result)
	}
}
