package wiring

import (
	"bufio"
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/api"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/route"
)

// contractPath is the hand-written SSOT contract, relative to this package.
const contractPath = "../../../contracts/openapi.yaml"

// v1Routes are the FastAPI GET paths the Go API must serve (crypto/forex dropped by D9, WebSockets dropped by D7).
var v1Routes = []string{
	"/",
	"/api/v1/crypto-test/{timezone}",
	"/api/v1/pairs/list",
	"/api/v1/pairs/{pair_name}/history",
	"/api/v1/pipeline/all",
	"/api/v1/pipeline/{pair}",
	"/api/v1/sst/",
	"/api/v1/sst/dates",
	"/api/v1/sst/grouped",
	"/api/v1/sst/winners",
	"/api/v1/sst/zones",
	"/health",
	"/ready",
}

// v2Routes are the /api/v2 GET paths served so far; the other v2 paths of the contract stay x-status planned.
var v2Routes = []string{
	"/api/v2/pairs/{chart}/candles",
	"/api/v2/pipeline/live-status",
	"/api/v2/sst/live-status",
	"/api/v2/trade/orders",
}

func init() { gin.SetMode(gin.TestMode) }

func builtEngine(t *testing.T) *gin.Engine {
	t.Helper()

	require.NoError(t, RegisterValidators())

	engine, err := api.New(api.Deps{Logger: slog.New(slog.DiscardHandler)}, New(Config{}).Routes)
	require.NoError(t, err)

	return engine
}

func registeredPaths(t *testing.T) []string {
	t.Helper()

	var paths []string

	for _, info := range builtEngine(t).Routes() {
		if info.Method != http.MethodGet {
			continue
		}

		path, _ := route.OpenAPIPath(info.Path)
		paths = append(paths, path)
	}

	slices.Sort(paths)

	return paths
}

// versionedPaths keeps the registered paths under prefix; the unversioned routes (/, /health, /ready) go with v1.
func versionedPaths(paths []string, prefix string) []string {
	var kept []string

	for _, path := range paths {
		if strings.HasPrefix(path, prefix) {
			kept = append(kept, path)
		}
	}

	return kept
}

func TestEveryV1RouteIsRegistered(t *testing.T) {
	t.Parallel()

	var v1 []string

	for _, path := range registeredPaths(t) {
		if !strings.HasPrefix(path, route.APIPrefixV2) {
			v1 = append(v1, path)
		}
	}

	assert.Equal(t, v1Routes, v1, "v2 modules never change the v1 route table")
}

func TestEveryV2RouteIsRegisteredUnderApiV2(t *testing.T) {
	t.Parallel()

	assert.Equal(t, v2Routes, versionedPaths(registeredPaths(t), route.APIPrefixV2))
}

func TestGeneratedSpecDocumentsEveryVersionedRoute(t *testing.T) {
	t.Parallel()

	document, err := api.BuildSpec(New(Config{}).Routes)
	require.NoError(t, err)

	var spec struct {
		Paths map[string]json.RawMessage `json:"paths"`
	}

	require.NoError(t, json.Unmarshal(document, &spec))

	for _, path := range slices.Concat(v1Routes, v2Routes) {
		if !strings.HasPrefix(path, "/api/") {
			continue
		}

		assert.Contains(t, spec.Paths, path, "the generated document must describe %s", path)
	}
}

var (
	pathLine        = regexp.MustCompile(`^  ["']?(/[^"'\s]*)["']?:\s*$`)
	methodLine      = regexp.MustCompile(`^    (get|put|post|delete|patch|head|options):`)
	operationIDLine = regexp.MustCompile(`^      operationId:\s*["']?([A-Za-z0-9_]+)["']?\s*$`)
)

// goOnlyRoutes are registered by the Go API but absent from the contract on purpose. Empty: /ready is documented
// (x-status planned). Add an entry only with a reason.
var goOnlyRoutes = map[string]bool{}

// contractOperations reads "<method> <path>" -> operationId from the paths section of the YAML contract with a line
// scan, so the test needs no YAML library.
func contractOperations(t *testing.T, document []byte) map[string]string {
	t.Helper()

	operations := map[string]string{}
	scanner := bufio.NewScanner(bytes.NewReader(document))
	inPaths, currentPath, currentOperation := false, "", ""

	for scanner.Scan() {
		line := strings.TrimRight(scanner.Text(), "\r")

		switch {
		case line == "paths:":
			inPaths = true
		case inPaths && line != "" && !strings.HasPrefix(line, " ") && !strings.HasPrefix(line, "#"):
			inPaths = false
		case inPaths && pathLine.MatchString(line):
			currentPath, currentOperation = pathLine.FindStringSubmatch(line)[1], ""
		case inPaths && currentPath != "" && methodLine.MatchString(line):
			currentOperation = methodLine.FindStringSubmatch(line)[1] + " " + currentPath
			operations[currentOperation] = ""
		case inPaths && currentOperation != "" && operationIDLine.MatchString(line):
			operations[currentOperation] = operationIDLine.FindStringSubmatch(line)[1]
		}
	}

	require.NoError(t, scanner.Err())

	return operations
}

func readContract(t *testing.T) map[string]string {
	t.Helper()

	document, err := os.ReadFile(contractPath)
	if os.IsNotExist(err) {
		t.Skip("contracts/openapi.yaml is not written yet")
	}

	require.NoError(t, err)

	operations := contractOperations(t, document)
	require.NotEmpty(t, operations, "no operation found under paths:")

	return operations
}

// TestContractListsEveryRegisteredRoute keeps contracts/openapi.yaml (the SSOT) and the Go route table equal.
func TestContractListsEveryRegisteredRoute(t *testing.T) {
	t.Parallel()

	operations := readContract(t)

	for _, path := range registeredPaths(t) {
		if goOnlyRoutes[path] {
			continue
		}

		_, documented := operations["get "+path]
		assert.True(t, documented, "contracts/openapi.yaml has no GET %s", path)
	}
}

// TestGeneratedOperationIDsMatchTheContract keeps the code-first ids equal to the contract, so exportopenapi diffs clean.
func TestGeneratedOperationIDsMatchTheContract(t *testing.T) {
	t.Parallel()

	operations := readContract(t)

	document, err := api.BuildSpec(New(Config{}).Routes)
	require.NoError(t, err)

	var spec struct {
		Paths map[string]map[string]struct {
			OperationID string `json:"operationId"`
		} `json:"paths"`
	}

	require.NoError(t, json.Unmarshal(document, &spec))

	for path, methods := range spec.Paths {
		for method, operation := range methods {
			want, documented := operations[method+" "+path]
			if assert.True(t, documented, "contract lacks %s %s", method, path) {
				assert.Equal(t, want, operation.OperationID, "%s %s", method, path)
			}
		}
	}
}

func TestContractScannerReadsPaths(t *testing.T) {
	t.Parallel()

	operations := contractOperations(t, []byte("openapi: 3.1.0\npaths:\n  /api/v1/sst/:\n    get:\n      operationId: \"listSst\"\n"+
		"  \"/api/v1/pipeline/{pair}\":\n    get:\ncomponents:\n  /not/a/path:\n    get:\n"))

	assert.Equal(t, map[string]string{"get /api/v1/sst/": "listSst", "get /api/v1/pipeline/{pair}": ""}, operations)
}

func TestProblemCatalogIsValid(t *testing.T) {
	t.Parallel()

	catalog, err := Problems()
	require.NoError(t, err)
	assert.NotEmpty(t, catalog.All())
}
