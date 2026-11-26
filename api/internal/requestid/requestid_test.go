package requestid_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/requestid"
)

func TestFrom(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name string
		ctx  func() context.Context
		want string
	}{
		{
			name: "when the context carries no id, returns empty",
			ctx:  context.Background,
			want: "",
		},
		{
			name: "when the context carries an id, returns it",
			ctx:  func() context.Context { return requestid.With(context.Background(), "request-1") },
			want: "request-1",
		},
		{
			name: "when an id is set twice, the latest wins",
			ctx: func() context.Context {
				return requestid.With(requestid.With(context.Background(), "first"), "second")
			},
			want: "second",
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			assert.Equal(t, test.want, requestid.From(test.ctx()))
		})
	}
}

func TestHeaderIsTheCanonicalCorrelationHeader(t *testing.T) {
	t.Parallel()

	assert.Equal(t, "X-Request-ID", requestid.Header)
}
