// Package requestid carries the request correlation ID on a context and names the header that transports it.
package requestid

import "context"

// Header is the HTTP header carrying the correlation ID, inbound from a proxy and outbound to a peer service.
const Header = "X-Request-ID"

type contextKey struct{}

// With returns ctx carrying the correlation ID id.
func With(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, contextKey{}, id)
}

// From returns the correlation ID ctx carries, or the empty string if it carries none.
func From(ctx context.Context) string {
	id, ok := ctx.Value(contextKey{}).(string)
	if !ok {
		return ""
	}

	return id
}
