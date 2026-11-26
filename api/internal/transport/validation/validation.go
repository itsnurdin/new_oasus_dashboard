// Package validation wires syntactic input validation into Gin's binding layer and translates bind failures into the
// typed apperror the problem middleware renders.
package validation

import (
	"errors"
	"reflect"
	"strings"
	"sync"

	"github.com/gin-gonic/gin"
	"github.com/gin-gonic/gin/binding"
	"github.com/go-playground/validator/v10"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

const (
	tagQuery               = "query"
	detailInvalidQuery     = "A query parameter has a value of the wrong type."
	detailValidationFailed = "Some values are invalid. Fix them and try again."
	messageIsInvalid       = "is invalid"
)

var registration struct {
	once sync.Once
	err  error
}

// Register names validation failures after the query or json tag. It runs at most once per process; cmd/server and
// the test helpers call it before the first request.
func Register() error {
	registration.once.Do(func() {
		engine, ok := binding.Validator.Engine().(*validator.Validate)
		if !ok {
			registration.err = errors.New("gin binding validator is not go-playground/validator")

			return
		}

		engine.RegisterTagNameFunc(fieldName)
	})

	return registration.err
}

func fieldName(field reflect.StructField) string {
	tag := field.Tag.Get(tagQuery)
	if tag == "" {
		tag = field.Tag.Get("json")
	}

	name, _, _ := strings.Cut(tag, ",")
	if name == "-" {
		return ""
	}

	return name
}

// Query binds the query string into T through its query tags and validates. Unlike mars it does not trim: the FastAPI
// passed values through untouched, and v1 parity (zone " Zone 1" matches nothing) wins over the reference rule.
func Query[T any](c *gin.Context) (T, error) {
	var query T

	if err := binding.MapFormWithTag(&query, c.Request.URL.Query(), tagQuery); err != nil {
		return query, apperror.MalformedRequest(detailInvalidQuery)
	}

	if err := binding.Validator.ValidateStruct(&query); err != nil {
		return query, translate(err)
	}

	return query, nil
}

// translate converts a validator failure into a 422 with one parameter violation per field.
func translate(err error) *apperror.Error {
	var validationErrors validator.ValidationErrors
	if !errors.As(err, &validationErrors) {
		return apperror.MalformedRequest(detailInvalidQuery)
	}

	violations := make([]apperror.Violation, 0, len(validationErrors))
	for _, fieldError := range validationErrors {
		violations = append(violations, apperror.Param(fieldError.Field(), messageFor(fieldError)))
	}

	return apperror.Validation(detailValidationFailed, violations...)
}

func messageFor(fieldError validator.FieldError) string {
	switch fieldError.Tag() {
	case "required":
		return "is required"
	case "min", "gte":
		return "must be at least " + fieldError.Param()
	case "max", "lte":
		return "must be at most " + fieldError.Param()
	case "oneof":
		return "must be one of [" + fieldError.Param() + "]"
	default:
		return messageIsInvalid
	}
}

// Invalid builds the 422 for one rejected parameter, for rules a binding tag cannot express.
func Invalid(param, detail string) *apperror.Error {
	return apperror.Validation(detailValidationFailed, apperror.Param(param, detail))
}
