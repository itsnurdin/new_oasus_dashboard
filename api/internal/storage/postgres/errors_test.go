package postgres

import (
	"context"
	"errors"
	"fmt"
	"net"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
)

func TestReadErrorClassifies(t *testing.T) {
	t.Parallel()

	require.NoError(t, ReadError(nil))
	require.ErrorIs(t, ReadError(fmt.Errorf("query: %w", context.DeadlineExceeded)), context.DeadlineExceeded)

	dial := &net.OpError{Op: "dial", Err: errors.New("connection refused")}
	assert.Equal(t, apperror.KindUnavailable, apperror.KindOf(ReadError(dial)))

	other := ReadError(errors.New("relation \"sst\" does not exist"))
	assert.Equal(t, apperror.KindInternal, apperror.KindOf(other))
	assert.Contains(t, other.Error(), "reading from database")
}

func TestOpenDoesNotDial(t *testing.T) {
	t.Parallel()

	client, err := Open(Config{DSN: "host=127.0.0.1 port=1 dbname=x user=x sslmode=disable connect_timeout=1"})
	if err != nil {
		t.Fatalf("Open must not dial: %v", err)
	}

	t.Cleanup(func() { _ = client.Close() })

	assert.Error(t, client.Ping(t.Context()))
}
