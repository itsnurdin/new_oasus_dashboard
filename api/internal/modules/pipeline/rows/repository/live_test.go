package repository

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDecodeCellsKeepsTextVerbatim(t *testing.T) {
	t.Parallel()

	cells, err := decodeCells(`{"time": "2026-12-01 09:30:00", "AQnum": 1.5, "MR": null, "crossnum": " 1xn "}`)
	require.NoError(t, err)
	assert.Equal(t, map[string]string{
		"time": "2026-12-01 09:30:00", "AQnum": "1.5", "MR": "", "crossnum": " 1xn ",
	}, cells, "strings as stored (the service strips), null is empty, a number keeps its JSON text")

	_, err = decodeCells(`[1]`)
	assert.Error(t, err)
}
