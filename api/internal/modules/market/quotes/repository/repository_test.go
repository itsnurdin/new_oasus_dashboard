package repository

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/modules/market/quotes/model"
)

func TestTableNameAppliesTheTimezoneSuffix(t *testing.T) {
	t.Parallel()

	tests := []struct {
		source   model.Source
		timezone model.Timezone
		want     string
	}{
		{model.PolyEURUSD, model.NewYork, "poly_eurusd_result"},
		{model.MetaqUSDCAD, model.Mexico, "metaq_usdcad_result_utcmin6"},
		{model.AmarketsEURUSD, model.Rio, "amarkets_eurusd_result_utcmin3"},
	}

	for _, test := range tests {
		got, err := TableName(test.source, test.timezone)
		require.NoError(t, err)
		assert.Equal(t, test.want, got)
	}
}

func TestTableNameRefusesAnythingOutsideTheAllowList(t *testing.T) {
	t.Parallel()

	_, err := TableName("poly_eurusd; DROP TABLE sst", model.NewYork)
	require.Error(t, err)

	_, err = TableName(model.PolyEURUSD, "utc")
	require.Error(t, err)
}
