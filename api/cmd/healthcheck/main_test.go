package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestProbeAcceptsOnly200AndFollowsNoRedirect(t *testing.T) {
	t.Parallel()

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/health":
			w.WriteHeader(http.StatusOK)
		case "/moved":
			http.Redirect(w, r, "/health", http.StatusFound)
		default:
			w.WriteHeader(http.StatusServiceUnavailable)
		}
	}))
	t.Cleanup(server.Close)

	address := strings.TrimPrefix(server.URL, "http://")

	require.NoError(t, probeAddress(address, "/health"))
	require.ErrorContains(t, probeAddress(address, "/ready"), "503")
	require.ErrorContains(t, probeAddress(address, "/moved"), "302")
}

func TestPortReadsTheServerVariable(t *testing.T) {
	t.Setenv("OASUS_HTTP__PORT", "9091")

	assert.Equal(t, "9091", port())
}
