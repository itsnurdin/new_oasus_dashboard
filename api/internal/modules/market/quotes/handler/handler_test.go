package handler

import (
	"context"
	"net/http"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

type stubService struct{}

func (stubService) CryptoTest(_ context.Context, timezone string) (model.Snapshot, error) {
	parsed, err := service.ParseTimezone(timezone)
	if err != nil {
		return model.Snapshot{}, err
	}

	row := postgres.Row{{Name: "time", Value: "2026-11-26 08:21:00"}, {Name: "mr", Value: "2"}, {Name: "aqnum", Value: 1.0}}

	return model.Snapshot{
		Series:   []model.Series{{Key: "poly_ethusd", Rows: []postgres.Row{row}}, {Key: "poly_btcusd", Rows: nil}},
		Timezone: parsed,
		TakenAt:  time.Date(2026, 11, 26, 8, 21, 30, 500000000, time.UTC),
		Count:    1,
	}, nil
}

func TestCryptoTestWritesTheV1Body(t *testing.T) {
	t.Parallel()

	engine, group := handlertest.NewRouter(t)
	New(stubService{}).RegisterRoutes(group)

	result := handlertest.Get(t, engine, "/api/v1/crypto-test/newyork")
	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, `{"data":{"poly_ethusd":[{"time":"2026-11-26 08:21:00","mr":"2","aqnum":1.0}],"poly_btcusd":[]},`+
		`"timezone":"newyork","timestamp":"2026-11-26T08:21:30.500000","count":1}`, string(result.Body))
}

func TestCryptoTestRejectsAnUnknownTimezoneWith400(t *testing.T) {
	t.Parallel()

	engine, group := handlertest.NewRouter(t)
	New(stubService{}).RegisterRoutes(group)

	result := handlertest.Get(t, engine, "/api/v1/crypto-test/utc")
	assert.Equal(t, http.StatusBadRequest, result.Status)
	assert.True(t, handlertest.DecodeProblem(t, result).HasParameter("timezone"))
}
