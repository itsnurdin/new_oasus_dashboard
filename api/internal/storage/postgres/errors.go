package postgres

import (
	"context"
	"errors"
	"fmt"
	"net"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

const detailDatabaseUnavailable = "The database is unavailable right now. Try again in a moment."

// ReadError classifies a failed read: a deadline stays a deadline (504 in the error middleware), a connection
// failure is 503, and anything else is wrapped as a 500 whose cause is logged, never sent.
func ReadError(err error) error {
	switch {
	case err == nil:
		return nil
	case errors.Is(err, context.DeadlineExceeded), errors.Is(err, context.Canceled):
		return err
	case isConnectionFailure(err):
		return apperror.Unavailable(detailDatabaseUnavailable, err)
	default:
		return fmt.Errorf("reading from database: %w", err)
	}
}

func isConnectionFailure(err error) bool {
	if _, ok := errors.AsType[*pgconn.ConnectError](err); ok {
		return true
	}

	if _, ok := errors.AsType[net.Error](err); ok {
		return true
	}

	return errors.Is(err, net.ErrClosed)
}
