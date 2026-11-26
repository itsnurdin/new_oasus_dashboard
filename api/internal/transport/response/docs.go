package response

import "github.com/swaggest/openapi-go"

// WithStatus returns an option that sets the HTTP status of a response content unit.
func WithStatus(status int) func(cu *openapi.ContentUnit) {
	return func(cu *openapi.ContentUnit) {
		cu.HTTPStatus = status
	}
}

// AddCommonErrors documents an application/problem+json Problem response for each given status.
func AddCommonErrors(operationContext openapi.OperationContext, statuses ...int) {
	for _, status := range statuses {
		operationContext.AddRespStructure(new(Problem), WithStatus(status), openapi.WithContentType(ContentTypeProblem))
	}
}
