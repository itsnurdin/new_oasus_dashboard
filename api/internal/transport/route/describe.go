package route

import (
	"fmt"
	"net/http"
	"reflect"
	"slices"
	"strings"

	"github.com/swaggest/openapi-go/openapi31"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
)

// commonErrorStatuses are the problems every v1 route can answer: bad input, rate limit, and the store failures.
var commonErrorStatuses = []int{
	http.StatusBadRequest, http.StatusUnprocessableEntity, http.StatusTooManyRequests,
	http.StatusInternalServerError, http.StatusServiceUnavailable, http.StatusGatewayTimeout,
}

// Describe adds one OpenAPI operation per route at APIPrefix plus routePrefix plus its Path, tagged tag, and registers
// tag with tagDescription.
func Describe(reflector *openapi31.Reflector, routePrefix, tag, tagDescription string, routes []Route) error {
	return describeUnder(reflector, APIPrefix, routePrefix, tag, tagDescription, routes)
}

// DescribeV2 is Describe for the routes of a v2 module: the operations sit at APIPrefixV2 plus routePrefix plus Path.
func DescribeV2(reflector *openapi31.Reflector, routePrefix, tag, tagDescription string, routes []Route) error {
	return describeUnder(reflector, APIPrefixV2, routePrefix, tag, tagDescription, routes)
}

func describeUnder(reflector *openapi31.Reflector, apiPrefix, routePrefix, tag, tagDescription string, routes []Route) error {
	if err := registerTag(reflector, tag, tagDescription); err != nil {
		return err
	}

	for _, entry := range routes {
		if err := describe(reflector, apiPrefix+routePrefix, tag, entry); err != nil {
			return fmt.Errorf("describing %s: %w", entry.ID, err)
		}
	}

	return nil
}

// DescribeAt documents routes mounted outside APIPrefix (the root info route).
func DescribeAt(reflector *openapi31.Reflector, prefix, tag string, routes []Route) error {
	for _, entry := range routes {
		if err := describe(reflector, prefix, tag, entry); err != nil {
			return fmt.Errorf("describing %s: %w", entry.ID, err)
		}
	}

	return nil
}

func registerTag(reflector *openapi31.Reflector, name, description string) error {
	if description == "" {
		return nil
	}

	for _, existing := range reflector.Spec.Tags {
		if existing.Name != name {
			continue
		}

		if existing.Description != nil && *existing.Description == description {
			return nil
		}

		return fmt.Errorf("tag %q is described twice with different text", name)
	}

	reflector.Spec.Tags = append(reflector.Spec.Tags, openapi31.Tag{Name: name, Description: &description})

	return nil
}

func describe(reflector *openapi31.Reflector, prefix, tag string, entry Route) error {
	path, parameters := OpenAPIPath(prefix + entry.Path)

	operationContext, err := reflector.NewOperationContext(entry.Method, path)
	if err != nil {
		return err
	}

	operationContext.SetID(entry.ID)
	operationContext.SetSummary(entry.Summary)
	operationContext.SetTags(tag)

	if entry.Description != "" {
		operationContext.SetDescription(entry.Description)
	}

	if len(parameters) > 0 {
		operationContext.AddReqStructure(pathParameters(parameters))
	}

	if entry.Request != nil && !isEmptyStruct(entry.Request) {
		operationContext.AddReqStructure(entry.Request)
	}

	operationContext.AddRespStructure(entry.Response, response.WithStatus(successStatus(entry.Status)))

	statuses := slices.Concat(commonErrorStatuses, entry.ErrorStatuses)
	slices.Sort(statuses)
	response.AddCommonErrors(operationContext, slices.Compact(statuses)...)

	return reflector.AddOperation(operationContext)
}

func successStatus(status int) int {
	if status == 0 {
		return http.StatusOK
	}

	return status
}

func isEmptyStruct(value any) bool {
	kind := reflect.TypeOf(value)
	for kind.Kind() == reflect.Pointer {
		kind = kind.Elem()
	}

	return kind.Kind() == reflect.Struct && kind.NumField() == 0
}

// OpenAPIPath turns a Gin path (":pair") into an OpenAPI path ("{pair}") and lists its parameters.
func OpenAPIPath(ginPath string) (string, []string) {
	segments := strings.Split(ginPath, "/")

	var parameters []string

	for index, segment := range segments {
		if name, ok := strings.CutPrefix(segment, ":"); ok {
			segments[index] = "{" + name + "}"
			parameters = append(parameters, name)
		}
	}

	return strings.Join(segments, "/"), parameters
}

// pathParameters builds the parameter struct the reflector reads.
func pathParameters(names []string) any {
	fields := make([]reflect.StructField, 0, len(names))

	for index, name := range names {
		fields = append(fields, reflect.StructField{
			Name: fmt.Sprintf("Param%d", index),
			Type: reflect.TypeFor[string](),
			Tag:  reflect.StructTag(fmt.Sprintf(`path:%q required:"true"`, name)),
		})
	}

	return reflect.New(reflect.StructOf(fields)).Interface()
}
