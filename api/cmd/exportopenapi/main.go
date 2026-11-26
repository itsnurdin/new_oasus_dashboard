// Command exportopenapi writes the code-first OpenAPI document to a file without a running server. CI compares it with
// the hand-written contract contracts/openapi.yaml (paths, parameters, response schemas).
package main

import (
	"flag"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/api"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/wiring"
)

const (
	artifactPermissions  = 0o600
	directoryPermissions = 0o750
	defaultTarget        = "build/openapi.json"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	target := flag.String("out", filepath.FromSlash(defaultTarget), "path of the OpenAPI document")

	flag.Parse()

	gin.SetMode(gin.ReleaseMode)

	if err := run(*target); err != nil {
		logger.Error("exporting openapi document", slog.String("error", err.Error()))
		os.Exit(1)
	}

	logger.Info("openapi document exported", slog.String("path", *target))
}

func run(target string) error {
	// No store is opened: building the modules touches none, and describing a route never runs it.
	payload, err := api.BuildSpec(wiring.New(wiring.Config{Logger: slog.New(slog.DiscardHandler)}).Routes)
	if err != nil {
		return fmt.Errorf("building the document: %w", err)
	}

	if err := os.MkdirAll(filepath.Dir(target), directoryPermissions); err != nil {
		return fmt.Errorf("creating artifact directory: %w", err)
	}

	if err := os.WriteFile(target, append(payload, '\n'), artifactPermissions); err != nil {
		return fmt.Errorf("writing artifact: %w", err)
	}

	return nil
}
