// Package postgres owns the connection lifecycle of the read-only dashboard database.
package postgres

import (
	"context"
	"fmt"
	"io"
	"log"
	"os"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage"
)

// The pool is small on purpose: one operator, a handful of GET routes, and a database other containers share.
const (
	pingTimeout     = 3 * time.Second
	maxOpenConns    = 5
	maxIdleConns    = 2
	connMaxIdleTime = 5 * time.Minute
	connMaxLifetime = 30 * time.Minute
	slowQuery       = 500 * time.Millisecond
)

// Config carries the connection settings. A nil Clock leaves the GORM default, the wall clock, in place.
type Config struct {
	DSN   string
	Clock func() time.Time
}

// Client is a Postgres handle. The API only reads, so it keeps one plain session.
type Client struct {
	db *gorm.DB
}

var _ storage.Resource = (*Client)(nil)

// Open builds the pool without dialing, so a database that is down at boot does not stop the server: /ready answers
// 503 until it returns and the CSV-backed Pipeline routes keep working (the local CSV viewer mode).
func Open(cfg Config) (*Client, error) {
	gormDB, err := gorm.Open(postgres.Open(cfg.DSN), gormConfig(cfg))
	if err != nil {
		return nil, fmt.Errorf("opening postgres: %w", err)
	}

	sqlDB, err := gormDB.DB()
	if err != nil {
		return nil, fmt.Errorf("accessing sql.DB handle: %w", err)
	}

	sqlDB.SetMaxOpenConns(maxOpenConns)
	sqlDB.SetMaxIdleConns(maxIdleConns)
	sqlDB.SetConnMaxIdleTime(connMaxIdleTime)
	sqlDB.SetConnMaxLifetime(connMaxLifetime)

	return &Client{db: gormDB}, nil
}

// DB returns the GORM session the repositories read through.
func (c *Client) DB() *gorm.DB {
	return c.db
}

// Ping reports whether the connection is usable, bounded by pingTimeout.
func (c *Client) Ping(ctx context.Context) error {
	sqlDB, err := c.db.DB()
	if err != nil {
		return fmt.Errorf("accessing sql.DB handle: %w", err)
	}

	ctx, cancel := context.WithTimeout(ctx, pingTimeout)
	defer cancel()

	if err := sqlDB.PingContext(ctx); err != nil {
		return fmt.Errorf("pinging postgres: %w", err)
	}

	return nil
}

// Close releases the connection pool.
func (c *Client) Close() error {
	sqlDB, err := c.db.DB()
	if err != nil {
		return fmt.Errorf("accessing sql.DB handle: %w", err)
	}

	if err := sqlDB.Close(); err != nil {
		return fmt.Errorf("closing postgres: %w", err)
	}

	return nil
}

// newLogger logs slow queries and errors but never a missing row, which callers read as an ordinary empty result.
func newLogger(writer io.Writer) logger.Interface {
	return logger.New(log.New(writer, "\r\n", log.LstdFlags), logger.Config{
		SlowThreshold:             slowQuery,
		LogLevel:                  logger.Warn,
		IgnoreRecordNotFoundError: true,
	})
}

func gormConfig(cfg Config) *gorm.Config {
	settings := &gorm.Config{
		TranslateError:         true,
		DisableAutomaticPing:   true,
		SkipDefaultTransaction: true,
		Logger:                 newLogger(os.Stderr),
	}
	if cfg.Clock != nil {
		settings.NowFunc = cfg.Clock
	}

	return settings
}
