package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRunWritesAnOpenAPI31Document(t *testing.T) {
	t.Parallel()

	target := filepath.Join(t.TempDir(), "nested", "openapi.json")
	require.NoError(t, run(target))

	payload, err := os.ReadFile(target) //nolint:gosec // G304: the file this test just wrote under t.TempDir()
	require.NoError(t, err)

	var document struct {
		OpenAPI string                     `json:"openapi"`
		Paths   map[string]json.RawMessage `json:"paths"`
	}

	require.NoError(t, json.Unmarshal(payload, &document))
	assert.Contains(t, document.OpenAPI, "3.1")
	assert.Contains(t, document.Paths, "/api/v1/sst/grouped")
}
