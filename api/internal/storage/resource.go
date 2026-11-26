// Package storage defines the lifecycle contract every backing store client satisfies.
package storage

import (
	"context"
	"io"
)

// Resource is the lifecycle surface the composition root needs: readiness probing and shutdown.
type Resource interface {
	Ping(ctx context.Context) error
	io.Closer
}
