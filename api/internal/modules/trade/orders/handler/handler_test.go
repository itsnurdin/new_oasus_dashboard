package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/dto"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/testsupport/handlertest"
)

// fixtureDir holds the golden bodies of the contract, relative to this package. The api/ Docker build context does not
// carry contracts/, so a missing contracts/ folder skips the golden tests (as the wiring contract test does).
const fixtureDir = "../../../../../../contracts/fixtures/synthetic/trade-orders"

type stubService struct {
	list    model.List
	err     error
	request service.Request
}

func (s *stubService) Orders(_ context.Context, request service.Request) (model.List, error) {
	s.request = request

	return s.list, s.err
}

func router(t *testing.T, stub *stubService) *gin.Engine {
	t.Helper()

	engine, group := handlertest.NewRouterV2(t)
	New(stub).RegisterRoutes(group)

	return engine
}

func readFixture(t *testing.T, name string) []byte {
	t.Helper()

	if _, err := os.Stat(filepath.Join(fixtureDir, "..", "..")); os.IsNotExist(err) {
		t.Skip("contracts/fixtures is not available in this build context")
	}

	root, err := os.OpenRoot(fixtureDir)
	require.NoError(t, err)

	t.Cleanup(func() { _ = root.Close() })

	body, err := root.ReadFile(name)
	require.NoError(t, err)

	return body
}

// listOf rebuilds the service answer that produces the fixture body: the fixture is decoded strictly into the wire
// type (an unknown key fails), then every wire value is mapped back onto the model.
func listOf(t *testing.T, body []byte) model.List {
	t.Helper()

	decoder := json.NewDecoder(bytes.NewReader(body))
	decoder.DisallowUnknownFields()

	var wire dto.Response
	require.NoError(t, decoder.Decode(&wire))

	from, err := time.Parse(time.DateOnly, wire.Meta.From)
	require.NoError(t, err)

	to, err := time.Parse(time.DateOnly, wire.Meta.To)
	require.NoError(t, err)

	asOf, err := time.Parse(time.RFC3339, wire.Meta.AsOfET)
	require.NoError(t, err)

	orders := make([]model.Order, 0, len(wire.Data))
	for _, order := range wire.Data {
		orders = append(orders, model.Order(order))
	}

	list := model.List{Orders: orders, Truncated: wire.Meta.Truncated, From: from, To: to, Chart: wire.Meta.Chart, AsOf: asOf}
	if wire.Meta.Switch != nil {
		list.Switch = &model.Switch{
			Kill: wire.Meta.Switch.Kill, Armed: wire.Meta.Switch.Armed,
			ChangedAtET: wire.Meta.Switch.ChangedAtET,
		}
	}

	return list
}

func TestOrdersWriteTheContractFixtures(t *testing.T) {
	t.Parallel()

	// The request of each fixture is the one INDEX.json records for it.
	fixtures := []struct{ name, from, to, query string }{
		{"three-positions.json", "2026-12-17", "2026-12-17", ""},
		{"empty-window.json", "2026-12-16", "2026-12-16", ""},
		{"not-filled-and-orphan.json", "2026-12-17", "2026-12-17", ""},
		{"terminal-and-attempts.json", "2026-12-17", "2026-12-17", ""},
		{"order-tiebreak.json", "2026-12-17", "2026-12-17", ""},
		{"amarkets-fold.json", "2026-10-25", "2026-10-25", ""},
		{"zone2-open-position.json", "2026-12-17", "2026-12-17", "&zone=Zone%202"},
	}

	for _, fixture := range fixtures {
		t.Run(fixture.name, func(t *testing.T) {
			t.Parallel()

			body := readFixture(t, fixture.name)
			stub := &stubService{list: listOf(t, body)}

			result := handlertest.Get(t, router(t, stub), "/api/v2/trade/orders?from="+fixture.from+"&to="+fixture.to+fixture.query)

			require.Equal(t, http.StatusOK, result.Status)
			assert.Equal(t, "application/json", result.ContentType)
			assert.JSONEq(t, string(body), string(result.Body))

			want := service.Request{From: fixture.from, To: fixture.to}
			if fixture.query != "" {
				want.Zone = new("Zone 2")
			}

			assert.Equal(t, want, stub.request)
		})
	}
}

func TestAnEmptyListIsAnArrayNotNull(t *testing.T) {
	t.Parallel()

	stub := &stubService{list: model.List{From: time.Date(2026, 12, 17, 0, 0, 0, 0, time.UTC), To: time.Date(2026, 12, 17, 0, 0, 0, 0, time.UTC)}}

	result := handlertest.Get(t, router(t, stub), "/api/v2/trade/orders?from=2026-12-17&to=2026-12-17")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Contains(t, string(result.Body), `"data":[]`)
	assert.Contains(t, string(result.Body), `"switch":null`)
}

func TestChartAndLimitReachTheService(t *testing.T) {
	t.Parallel()

	stub := &stubService{}

	result := handlertest.Get(t, router(t, stub), "/api/v2/trade/orders?from=2026-12-01&to=2026-12-17&chart=aeth&limit=50")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, service.Request{From: "2026-12-01", To: "2026-12-17", Chart: new("aeth"), Limit: new(50)}, stub.request)
}

func TestZoneReachesTheServiceAndABadZoneFromTheServiceIs422(t *testing.T) {
	t.Parallel()

	stub := &stubService{}

	result := handlertest.Get(t, router(t, stub), "/api/v2/trade/orders?from=2026-12-17&to=2026-12-17&zone=Zone%202")

	require.Equal(t, http.StatusOK, result.Status)
	assert.Equal(t, service.Request{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 2")}, stub.request)

	failing := &stubService{err: apperror.Validation("Some values are invalid. Fix them and try again.", apperror.Param("zone", "must be one of"))}

	result = handlertest.Get(t, router(t, failing), "/api/v2/trade/orders?from=2026-12-17&to=2026-12-17&zone=Zone%203")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)
	assert.True(t, handlertest.DecodeProblem(t, result).HasParameter("zone"))
}

func TestAMissingFromOrToIs422NamingTheParameter(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v2/trade/orders?to=2026-12-17")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)

	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, "validation-error", problem.Slug())
	assert.True(t, problem.HasParameter("from"))
}

func TestALimitThatIsNotANumberIs400(t *testing.T) {
	t.Parallel()

	result := handlertest.Get(t, router(t, &stubService{}), "/api/v2/trade/orders?from=2026-12-17&to=2026-12-17&limit=many")

	assert.Equal(t, http.StatusBadRequest, result.Status)
	assert.Equal(t, "malformed-request", handlertest.DecodeProblem(t, result).Slug())
}

func TestABadWindowFromTheServiceIs422LikeTheFixture(t *testing.T) {
	t.Parallel()

	want := readProblem(t, "window-too-long.json")
	stub := &stubService{err: apperror.Validation(want.Detail, apperror.Param("to", want.Errors[0].Detail))}

	result := handlertest.Get(t, router(t, stub), "/api/v2/trade/orders?from=2025-01-01&to=2026-12-17")

	assert.Equal(t, http.StatusUnprocessableEntity, result.Status)

	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, want.Type, problem.Type, "the 422 fixture carries the validation-error problem type the handler returns")
	assert.Equal(t, want.Title, problem.Title)
	assert.Equal(t, want.Status, problem.Status)
	assert.Equal(t, want.Detail, problem.Detail)
	assert.Equal(t, want.Errors, problem.Errors)
	assert.True(t, problem.HasParameter("to"))
}

func TestAMissingViewIs503LikeTheFixture(t *testing.T) {
	t.Parallel()

	want := readProblem(t, "ledger-not-installed.json")
	stub := &stubService{err: apperror.Unavailable(service.DetailNotInstalled, nil)}

	result := handlertest.Get(t, router(t, stub), "/api/v2/trade/orders?from=2026-12-17&to=2026-12-17")

	assert.Equal(t, http.StatusServiceUnavailable, result.Status)

	problem := handlertest.DecodeProblem(t, result)
	assert.Equal(t, want.Type, problem.Type)
	assert.Equal(t, want.Status, problem.Status)
	assert.Equal(t, want.Title, problem.Title)
	assert.Equal(t, want.Detail, problem.Detail)
	assert.Equal(t, "unavailable", problem.Slug())
}

func TestAnUnexpectedFailureIs500WithoutTheCause(t *testing.T) {
	t.Parallel()

	stub := &stubService{err: errors.New("reading from database: relation exploded")}

	result := handlertest.Get(t, router(t, stub), "/api/v2/trade/orders?from=2026-12-17&to=2026-12-17")

	assert.Equal(t, http.StatusInternalServerError, result.Status)
	assert.NotContains(t, string(result.Body), "exploded")
}

// readProblem decodes a problem fixture of the contract.
func readProblem(t *testing.T, name string) handlertest.Problem {
	t.Helper()

	var problem handlertest.Problem
	require.NoError(t, json.Unmarshal(readFixture(t, name), &problem))

	return problem
}
