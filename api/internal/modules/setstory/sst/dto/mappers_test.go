package dto

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/model"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/setstory/sst/service"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

func maxCapRecord(maxCap *model.MaxCap) model.Record {
	return model.Record{ID: 7, Pair: "poly-ethusd", Glossary: []*string{}, MaxCap: maxCap}
}

func encode(t *testing.T, value any) string {
	t.Helper()

	encoded, err := response.Marshal(value)
	require.NoError(t, err)

	return string(encoded)
}

func TestListOmitsMaxCapWhenTheColumnsAreAbsent(t *testing.T) {
	t.Parallel()

	body := encode(t, ToListResponse([]model.Record{maxCapRecord(nil)}))

	assert.NotContains(t, body, "max_cap")
}

func TestListWritesMaxCapAsNumberOrNull(t *testing.T) {
	t.Parallel()

	value, cumulative, zero := 4.5, 9.5, 0.0

	body := encode(t, ToListResponse([]model.Record{
		maxCapRecord(&model.MaxCap{Value: &value, Cumulative: &cumulative}),
		maxCapRecord(&model.MaxCap{}),
		maxCapRecord(&model.MaxCap{Value: &zero, Cumulative: &cumulative}),
	}))

	assert.Contains(t, body, `"glossary":[],"created_at":null,"max_cap":4.5,"max_cap_cum":9.5}`)
	assert.Contains(t, body, `"max_cap":null,"max_cap_cum":null}`)
	assert.Contains(t, body, `"max_cap":0.0,"max_cap_cum":9.5}`, "V = 0 stays 0.0")
}

func TestGroupedWritesMaxCapAsNumberOrNullAndOmitsItWhenAbsent(t *testing.T) {
	t.Parallel()

	value, cumulative := 2.0, 2.0

	body := encode(t, ToGroupedResponse([]service.PairGroup{{
		Pair: "poly-ethusd", Records: []model.Record{
			maxCapRecord(&model.MaxCap{Value: &value, Cumulative: &cumulative}),
			maxCapRecord(&model.MaxCap{}),
			maxCapRecord(nil),
		},
	}}))

	assert.Contains(t, body, `"max_cap":2.0,"max_cap_cum":2.0}`)
	assert.Contains(t, body, `"max_cap":null,"max_cap_cum":null}`)
	assert.Equal(t, 2, countOf(body, "max_cap\":"), "the third record has no max_cap key")
}

func countOf(text, part string) int {
	count := 0

	for index := 0; index+len(part) <= len(text); index++ {
		if text[index:index+len(part)] == part {
			count++
		}
	}

	return count
}
