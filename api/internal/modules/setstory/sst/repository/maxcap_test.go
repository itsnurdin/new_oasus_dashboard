package repository

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
)

type countingProbe struct {
	calls   int
	results []bool
	errs    []error
}

func (p *countingProbe) check(context.Context) (bool, error) {
	index := p.calls
	p.calls++

	return p.results[index], p.errs[index]
}

func TestTheColumnProbeRunsOnceAndCachesAPresentAnswer(t *testing.T) {
	t.Parallel()

	probe := &countingProbe{results: []bool{true, false}, errs: []error{nil, nil}}
	columns := newColumnProbe(probe.check)

	for range 3 {
		present, err := columns.Has(t.Context())
		require.NoError(t, err)
		assert.True(t, present)
	}

	assert.Equal(t, 1, probe.calls, "checked once, not per request")
}

func TestTheColumnProbeCachesAnAbsentAnswerToo(t *testing.T) {
	t.Parallel()

	probe := &countingProbe{results: []bool{false, true}, errs: []error{nil, nil}}
	columns := newColumnProbe(probe.check)

	for range 2 {
		present, err := columns.Has(t.Context())
		require.NoError(t, err)
		assert.False(t, present)
	}

	assert.Equal(t, 1, probe.calls)
}

func TestAFailedProbeIsNotCachedSoTheNextRequestRetries(t *testing.T) {
	t.Parallel()

	probe := &countingProbe{results: []bool{false, true}, errs: []error{errors.New("down"), nil}}
	columns := newColumnProbe(probe.check)

	_, err := columns.Has(t.Context())
	require.Error(t, err)

	present, err := columns.Has(t.Context())
	require.NoError(t, err)
	assert.True(t, present)
	assert.Equal(t, 2, probe.calls)
}

func TestBuildRecordsSelectsTheMaxCapColumnsOnlyWhenAsked(t *testing.T) {
	t.Parallel()

	without, _ := buildRecords(service.RecordQuery{WithCreatedAt: true})
	assert.NotContains(t, without, "max_cap")

	with, _ := buildRecords(service.RecordQuery{WithCreatedAt: true, WithMaxCap: true})
	assert.Contains(t, with, "max_cap::float8 AS max_cap, max_cap_cum::float8 AS max_cap_cum")
	assert.Contains(t, with, ", created_at, max_cap::float8 AS max_cap, max_cap_cum::float8 AS max_cap_cum FROM sst WHERE 1=1")
}

func TestWinnerStatementsNeverSelectMaxCap(t *testing.T) {
	t.Parallel()

	heads, _ := buildWinnerHeads("Zone 1", nil)
	children, _ := buildWinnerChildren("Zone 1", nil)

	assert.NotContains(t, heads, "max_cap")
	assert.NotContains(t, children, "max_cap")
}

func TestToRecordKeepsMaxCapAbsentWhenTheColumnsWereNotSelected(t *testing.T) {
	t.Parallel()

	record, err := toRecord(recordRow{ID: 1})
	require.NoError(t, err)
	assert.Nil(t, record.MaxCap, "no column: absent, not null")
}

func TestToRecordMapsNumberNullAndZeroWhenTheColumnsWereSelected(t *testing.T) {
	t.Parallel()

	four, five, zero := 4.5, 9.5, 0.0

	withValues, err := toRecord(recordRow{ID: 1, hasMaxCap: true, MaxCap: &four, MaxCapCum: &five})
	require.NoError(t, err)
	require.NotNil(t, withValues.MaxCap)
	assert.InDelta(t, 4.5, *withValues.MaxCap.Value, 0)
	assert.InDelta(t, 9.5, *withValues.MaxCap.Cumulative, 0)

	withNulls, err := toRecord(recordRow{ID: 2, hasMaxCap: true})
	require.NoError(t, err)
	require.NotNil(t, withNulls.MaxCap, "the column exists, the value is NULL")
	assert.Nil(t, withNulls.MaxCap.Value)
	assert.Nil(t, withNulls.MaxCap.Cumulative)

	withZero, err := toRecord(recordRow{ID: 3, hasMaxCap: true, MaxCap: &zero, MaxCapCum: &five})
	require.NoError(t, err)
	assert.InDelta(t, 0.0, *withZero.MaxCap.Value, 0)
}
