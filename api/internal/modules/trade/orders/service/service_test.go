package service

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/trade/orders/model"
)

type stubRepository struct {
	installed    bool
	installedErr error
	zoneColumn   bool
	zoneErr      error
	orders       []model.Order
	ordersErr    error
	state        *model.Switch
	switchErr    error

	query   Query
	queried bool
}

func (s *stubRepository) Installed(context.Context) (bool, error) { return s.installed, s.installedErr }

func (s *stubRepository) HasZoneColumn(context.Context) (bool, error) { return s.zoneColumn, s.zoneErr }

func (s *stubRepository) Orders(_ context.Context, query Query) ([]model.Order, error) {
	s.query, s.queried = query, true

	return s.orders, s.ordersErr
}

func (s *stubRepository) Switch(context.Context) (*model.Switch, error) { return s.state, s.switchErr }

func fixedClock() clock.Clock {
	return clock.NewSettable(time.Date(2026, 12, 17, 23, 30, 0, 0, time.UTC)).Clock()
}

func request(from, to string) Request { return Request{From: from, To: to} }

func rows(count int) []model.Order {
	orders := make([]model.Order, count)
	for index := range orders {
		orders[index] = model.Order{Chart: "aeth", State: "closed"}
	}

	return orders
}

func TestOrdersAnswersTheWindowTheSwitchAndTheEtClock(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{installed: true, orders: rows(2), state: &model.Switch{Kill: true, ChangedAtET: "x"}}

	list, err := New(stub, fixedClock()).Orders(t.Context(), Request{From: "2026-12-16", To: "2026-12-17", Chart: new("aeth")})
	require.NoError(t, err)

	assert.Equal(t, Query{
		From: time.Date(2026, 12, 16, 0, 0, 0, 0, time.UTC), To: time.Date(2026, 12, 17, 0, 0, 0, 0, time.UTC),
		Chart: new("aeth"), Zone: ZoneOne, Limit: DefaultLimit + 1,
	}, stub.query)
	assert.Len(t, list.Orders, 2)
	assert.False(t, list.Truncated)
	assert.Equal(t, &model.Switch{Kill: true, ChangedAtET: "x"}, list.Switch)
	assert.Equal(t, new("aeth"), list.Chart)
	assert.Equal(t, "2026-12-17T18:30:00-05:00", list.AsOf.Format(time.RFC3339), "the API clock is shown on the ET clock")
}

func TestOrdersOfAnEmptyWindowIsAnEmptySliceNotNull(t *testing.T) {
	t.Parallel()

	list, err := New(&stubRepository{installed: true}, fixedClock()).Orders(t.Context(), request("2026-12-17", "2026-12-17"))
	require.NoError(t, err)

	assert.NotNil(t, list.Orders)
	assert.Empty(t, list.Orders)
	assert.Nil(t, list.Switch, "no switch row stays nil")
}

func TestOrdersAsksForOneRowMoreThanTheLimitAndReportsTruncation(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{installed: true, orders: rows(4)}

	list, err := New(stub, fixedClock()).Orders(t.Context(), Request{From: "2026-12-17", To: "2026-12-17", Limit: new(3)})
	require.NoError(t, err)

	assert.Equal(t, 4, stub.query.Limit, "limit + 1")
	assert.True(t, list.Truncated)
	assert.Len(t, list.Orders, 3, "the extra row is dropped")
}

func TestOrdersAtTheLimitIsNotTruncated(t *testing.T) {
	t.Parallel()

	list, err := New(&stubRepository{installed: true, orders: rows(3)}, fixedClock()).
		Orders(t.Context(), Request{From: "2026-12-17", To: "2026-12-17", Limit: new(3)})
	require.NoError(t, err)

	assert.False(t, list.Truncated)
	assert.Len(t, list.Orders, 3)
}

func TestOrdersWithAMissingViewIs503AndReadsNothing(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{installed: false}

	_, err := New(stub, fixedClock()).Orders(t.Context(), request("2026-12-17", "2026-12-17"))

	var problem *apperror.Error

	require.ErrorAs(t, err, &problem)
	assert.Equal(t, apperror.KindUnavailable, problem.Kind())
	assert.Equal(t, "trade ledger not installed", problem.Detail())
	assert.False(t, stub.queried)
}

func TestOrdersChecksTheParametersBeforeTheDatabase(t *testing.T) {
	t.Parallel()

	stub := &stubRepository{installedErr: errors.New("must not be asked")}

	_, err := New(stub, fixedClock()).Orders(t.Context(), request("nope", "2026-12-17"))

	var problem *apperror.Error

	require.ErrorAs(t, err, &problem)
	assert.Equal(t, apperror.KindValidation, problem.Kind())
}

func TestOrdersRejectsEveryBadParameterAndNamesIt(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name      string
		request   Request
		wantNames []string
		wantText  string
	}{
		{"from is not a date", request("17-12-2026", "2026-12-17"), []string{"from"}, ""},
		{"to is not a date", request("2026-12-17", "2026-02-30"), []string{"to"}, ""},
		{"both dates are bad", request("x", "y"), []string{"from", "to"}, ""},
		{"to is before from", request("2026-12-17", "2026-12-16"), []string{"to"}, ""},
		{"window is 367 trading days", request("2025-12-16", "2026-12-17"), []string{"to"}, "window exceeds 366 trading days"},
		{"chart is unknown", Request{From: "2026-12-17", To: "2026-12-17", Chart: new("ethusd")}, []string{"chart"}, ""},
		{"chart is empty", Request{From: "2026-12-17", To: "2026-12-17", Chart: new("")}, []string{"chart"}, ""},
		{"limit is 0", Request{From: "2026-12-17", To: "2026-12-17", Limit: new(0)}, []string{"limit"}, ""},
		{"limit is 5001", Request{From: "2026-12-17", To: "2026-12-17", Limit: new(5001)}, []string{"limit"}, ""},
		{"several are bad", Request{From: "x", To: "2026-12-17", Chart: new("zz"), Limit: new(-1)}, []string{"from", "chart", "limit"}, ""},
		{"zone is unknown", Request{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 4")}, []string{"zone"}, ""},
		{"zone is case folded", Request{From: "2026-12-17", To: "2026-12-17", Zone: new("zone 2")}, []string{"zone"}, ""},
		{"zone is padded", Request{From: "2026-12-17", To: "2026-12-17", Zone: new(" Zone 2")}, []string{"zone"}, ""},
		{"zone with chart and limit", Request{From: "x", To: "2026-12-17", Chart: new("zz"), Zone: new("Z"), Limit: new(0)}, []string{"from", "chart", "zone", "limit"}, ""},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			stub := &stubRepository{installed: true}

			_, err := New(stub, fixedClock()).Orders(t.Context(), testCase.request)

			var problem *apperror.Error

			require.ErrorAs(t, err, &problem)
			assert.Equal(t, apperror.KindValidation, problem.Kind())
			assert.False(t, stub.queried)

			var names []string
			for _, violation := range problem.Violations() {
				_, name := violation.Locator()
				names = append(names, name)
			}

			assert.Equal(t, testCase.wantNames, names)

			if testCase.wantText != "" {
				assert.Equal(t, testCase.wantText, problem.Detail())
			}
		})
	}
}

func TestOrdersAcceptsTheEdgesOfTheRules(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		request Request
	}{
		{"one day", request("2026-12-17", "2026-12-17")},
		{"365 days between from and to", request("2025-12-17", "2026-12-17")},
		{"limit 1", Request{From: "2026-12-17", To: "2026-12-17", Limit: new(1)}},
		{"limit 5000", Request{From: "2026-12-17", To: "2026-12-17", Limit: new(5000)}},
		{"a chart without orders", Request{From: "2026-12-17", To: "2026-12-17", Chart: new("peth")}},
		{"zone 1 named", Request{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 1")}},
		{"zone 2", Request{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 2")}},
		{"zone empty is zone 1", Request{From: "2026-12-17", To: "2026-12-17", Zone: new("")}},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			_, err := New(&stubRepository{installed: true}, fixedClock()).Orders(t.Context(), testCase.request)

			require.NoError(t, err)
		})
	}
}

func TestOrdersPassesRepositoryFailuresThrough(t *testing.T) {
	t.Parallel()

	boom := errors.New("boom")

	tests := []struct {
		name string
		stub *stubRepository
	}{
		{"probe fails", &stubRepository{installedErr: boom}},
		{"orders fail", &stubRepository{installed: true, ordersErr: boom}},
		{"switch fails", &stubRepository{installed: true, switchErr: boom}},
		{"zone probe fails", &stubRepository{installed: true, zoneErr: boom}},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			_, err := New(testCase.stub, fixedClock()).Orders(t.Context(), request("2026-12-17", "2026-12-17"))

			require.ErrorIs(t, err, boom)
		})
	}
}

func TestOrdersZoneSelection(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name       string
		zone       *string
		zoneColumn bool
		wantZone   string
		wantRead   bool
		wantOrders int
	}{
		{"absent is zone 1, column present", nil, true, "Zone 1", true, 2},
		{"absent is zone 1, no column yet", nil, false, "Zone 1", true, 2},
		{"empty is zone 1", new(""), true, "Zone 1", true, 2},
		{"zone 1 named", new("Zone 1"), true, "Zone 1", true, 2},
		{"zone 1 named, no column yet", new("Zone 1"), false, "Zone 1", true, 2},
		{"zone 2, column present", new("Zone 2"), true, "Zone 2", true, 2},
		{"zone 2, no column yet: empty, nothing read", new("Zone 2"), false, "", false, 0},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			stub := &stubRepository{
				installed: true, zoneColumn: testCase.zoneColumn, orders: rows(2), state: &model.Switch{Armed: true},
			}

			list, err := New(stub, fixedClock()).Orders(t.Context(), Request{From: "2026-12-17", To: "2026-12-17", Zone: testCase.zone})
			require.NoError(t, err)

			assert.Equal(t, testCase.wantRead, stub.queried)
			assert.Len(t, list.Orders, testCase.wantOrders)
			assert.NotNil(t, list.Orders, "an empty answer is a slice, never null")
			assert.False(t, list.Truncated)
			assert.Equal(t, &model.Switch{Armed: true}, list.Switch, "the switch is read whatever the zone")

			if testCase.wantRead {
				assert.Equal(t, testCase.wantZone, stub.query.Zone)
				assert.Equal(t, testCase.zoneColumn, stub.query.ZoneColumn)
			}
		})
	}
}

// D-56: Zone 3 is a known zone. Without its orders (P3_044) the view answers none; without the zone column (no P3_042)
// the view is not read at all.
func TestOrdersAcceptsZone3AndIsEmptyWithoutItsOrders(t *testing.T) {
	t.Parallel()

	for _, hasZoneColumn := range []bool{true, false} {
		stub := &stubRepository{installed: true, zoneColumn: hasZoneColumn}

		list, err := New(stub, fixedClock()).Orders(t.Context(), Request{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 3")})
		require.NoError(t, err)

		assert.Empty(t, list.Orders)
		assert.NotNil(t, list.Orders)
		assert.Equal(t, hasZoneColumn, stub.queried)
	}
}

func TestAnUnknownZoneMessageNamesEveryZoneOfTheTable(t *testing.T) {
	t.Parallel()

	_, err := New(&stubRepository{installed: true}, fixedClock()).Orders(t.Context(),
		Request{From: "2026-12-17", To: "2026-12-17", Zone: new("Zone 4")})

	var problem *apperror.Error

	require.ErrorAs(t, err, &problem)
	require.Len(t, problem.Violations(), 1)
	assert.Contains(t, fmt.Sprintf("%+v", problem.Violations()[0]),
		`must be one of ["Zone 0" "Zone 0.5" "Zone 1" "Zone 1.5" "Zone 2" "Zone 2.5" "Zone 3" "Zone 3.5"]`)
}
