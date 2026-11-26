// Package main implements the Docker HEALTHCHECK probe binary for oasus-server (distroless has no curl).
package main

import (
	"context"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"time"
)

const (
	defaultPort  = "8080"
	probeTimeout = 2 * time.Second
)

func main() {
	path := flag.String("path", "/health", "HTTP path to probe")

	flag.Parse()

	if err := probe(*path); err != nil {
		_, _ = fmt.Fprintf(os.Stderr, "healthcheck: %s\n", err)

		os.Exit(1)
	}
}

// probe uses the literal 127.0.0.1, never "localhost": inside a container localhost resolves to ::1 first, and with
// IPv6 disabled that is a connection-refused unrelated to health.
func probe(path string) error {
	return probeAddress(net.JoinHostPort("127.0.0.1", port()), path)
}

func probeAddress(address, path string) error {
	url := "http://" + address + path

	ctx, cancel := context.WithTimeout(context.Background(), probeTimeout)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return fmt.Errorf("build request: %w", err)
	}

	response, err := newProbeClient().Do(req)
	if err != nil {
		return fmt.Errorf("do request: %w", err)
	}
	defer func() { _ = response.Body.Close() }()

	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("unexpected status: %d", response.StatusCode)
	}

	return nil
}

// newProbeClient follows no redirect: the probe reads the status of the one address it names.
func newProbeClient() *http.Client {
	return &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}

func port() string {
	if p := os.Getenv("OASUS_HTTP__PORT"); p != "" {
		return p
	}

	return defaultPort
}
