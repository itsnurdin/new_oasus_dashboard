package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"reflect"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/swaggest/jsonschema-go"
	"github.com/swaggest/openapi-go/openapi31"
)

const (
	apiTitle   = "OASUS Dashboard API"
	apiVersion = "1.0.0"

	// openAPIPath is where the generated document is served in development.
	openAPIPath = "/openapi.json"

	apiDescription = `Read-only API of the OASUS crypto dashboard: the Set Story table sst, the *_result market tables and
the System B pipeline CSV files.

## v1 bodies

Every /api/v1 success body is the shape the FastAPI answered with (success, count, pairs_count, winners_count, zones,
dates, data), so the web client parses it unchanged. Floats are written as Python floats (12.0), timestamps as
isoformat() in UTC (+00:00), and glossary is always an array.

## Errors

Every error is RFC 9457 application/problem+json: {"type", "title", "status", "detail", "instance", "errors"}; each errors
item names a "parameter". A bad query value is 422 (400 when it is not a number), a database outage 503, a deadline 504.
The cause of a 5xx is logged with the request id, never sent.

## Trading day

date_filter=D selects the trading day D of the zone (Zone 1 2026-09-08 is 7-8 Sep). A zone day starts at D-1 11:00 (Zone 0),
D-1 14:00 (Zone 0.5), D-1 17:00 (Zone 1), D-1 20:00 (Zone 1.5), D-1 23:00 (Zone 2), D 02:00 (Zone 2.5), D 05:00 (Zone 3) or
D 08:00 (Zone 3.5) ET and lasts until the same hour of the next date.

## Operations

GET / (root info), GET /health (liveness) and GET /ready (database ping) are unversioned. This document is served only
in development; the hand-written contract is contracts/openapi.yaml.`
)

// buildSpec assembles the OpenAPI 3.1 document from the modules and returns it as JSON.
func buildSpec(modules []Module) ([]byte, error) {
	reflector := openapi31.NewReflector()
	reflector.Spec.Info.WithTitle(apiTitle).WithVersion(apiVersion).WithDescription(apiDescription)

	schemaReflector := reflector.JSONSchemaReflector()
	schemaReflector.DefaultOptions = append(
		schemaReflector.DefaultOptions,
		jsonschema.InterceptDefName(flattenDefName),
		jsonschema.InterceptProp(requireAlwaysPresentFields),
	)

	for _, described := range modules {
		if err := described.DescribeRoutes(reflector); err != nil {
			return nil, fmt.Errorf("describing routes: %w", err)
		}
	}

	document, err := json.Marshal(reflector.Spec)
	if err != nil {
		return nil, fmt.Errorf("marshaling openapi spec: %w", err)
	}

	return document, nil
}

// BuildSpec renders the document without an engine; cmd/exportopenapi and the contract test use it.
func BuildSpec(routes Routes) ([]byte, error) {
	return buildSpec(routes.all())
}

type definitionNamer interface {
	DefName() string
}

func flattenDefName(t reflect.Type, defaultDefName string) string {
	if namer, ok := reflect.TypeAssert[definitionNamer](reflect.Zero(t)); ok {
		return namer.DefName()
	}

	name := t.Name()
	if name == "" {
		return defaultDefName
	}

	return strings.ToUpper(name[:1]) + name[1:]
}

// requireAlwaysPresentFields marks every response member without omitempty or omitzero as required: bodies always carry them.
func requireAlwaysPresentFields(params jsonschema.InterceptPropParams) error {
	if params.Processed {
		return nil
	}

	if _, isRequestField := params.Field.Tag.Lookup("query"); isRequestField {
		return nil
	}

	jsonTag := params.Field.Tag.Get("json")
	if strings.Contains(jsonTag, ",omitempty") || strings.Contains(jsonTag, ",omitzero") || jsonTag == "" {
		return nil
	}

	params.ParentSchema.Required = append(params.ParentSchema.Required, params.Name)

	return nil
}

// registerOpenAPIRoutes mounts the document in development only. No Swagger UI: it would need a CDN and a relaxed CSP.
func registerOpenAPIRoutes(engine *gin.Engine, serve bool, modules []Module) error {
	if !serve {
		return nil
	}

	document, err := buildSpec(modules)
	if err != nil {
		return err
	}

	engine.GET(openAPIPath, func(c *gin.Context) {
		c.Data(http.StatusOK, "application/json; charset=utf-8", document)
	})

	return nil
}
