package route

import (
	"context"
	"net/http"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/response"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/transport/validation"
)

// Spec describes one GET endpoint built by Read.
type Spec struct {
	Path          string
	ID            string
	Summary       string
	Description   string
	ErrorStatuses []int
	// Documented replaces the success schema derived from Resp, for bodies whose keys are only known at run time.
	Documented any
}

// Bind reads the request input of one route.
type Bind[In any] func(c *gin.Context) (In, error)

// QueryBind binds In from the query string through validation.Query.
func QueryBind[In any]() Bind[In] {
	return validation.Query[In]
}

// Read builds a GET route that binds In, calls the service through call and answers 200 with the v1 body Resp.
// A handler never writes HTTP by hand: errors go to c.Error and the problem middleware renders them.
func Read[In, Resp any](spec Spec, bind Bind[In], call func(ctx context.Context, input In) (Resp, error)) Route {
	var documented any = new(Resp)
	if spec.Documented != nil {
		documented = spec.Documented
	}

	return Route{
		Method:        http.MethodGet,
		Path:          spec.Path,
		ID:            spec.ID,
		Summary:       spec.Summary,
		Description:   spec.Description,
		Request:       new(In),
		Response:      documented,
		ErrorStatuses: spec.ErrorStatuses,
		Handle: func(c *gin.Context) {
			input, err := bind(c)
			if err != nil {
				_ = c.Error(err)

				return
			}

			result, err := call(c.Request.Context(), input)
			if err != nil {
				_ = c.Error(err)

				return
			}

			response.V1(c, result)
		},
	}
}

// NoInput is the input of a route that reads nothing from the request.
type NoInput struct{}

// BindNothing is the binder of a route without input.
func BindNothing(*gin.Context) (NoInput, error) { return NoInput{}, nil }
