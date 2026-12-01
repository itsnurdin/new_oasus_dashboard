// Package pgtest opens a session on the throwaway database of the integration tests, inside a schema of its own.
// It is imported only from _test.go files behind //go:build integration.
package pgtest

import (
	"cmp"
	"fmt"
	"os"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"

	"gorm.io/gorm"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/storage/postgres"
)

var counter atomic.Int64

// Open skips the test unless OASUS_POSTGRES__HOST names a server and OASUS_POSTGRES__NAME a database whose name
// contains "test" (never the VM). It creates a fresh schema called <prefix>_<pid>_<n>, returns a session whose
// search_path starts with it, and drops the schema when the test ends. Tests may write into it: it is throwaway data
// in a throwaway database, and the code under test still only reads.
func Open(tb testing.TB, prefix string) *gorm.DB {
	tb.Helper()

	name := os.Getenv("OASUS_POSTGRES__NAME")
	host := os.Getenv("OASUS_POSTGRES__HOST")

	if host == "" || !strings.Contains(name, "test") {
		tb.Skip("set OASUS_POSTGRES__* to a throwaway database whose name contains \"test\"")
	}

	schema := fmt.Sprintf("%s_%d_%d", prefix, os.Getpid(), counter.Add(1))

	admin := connect(tb, host, name, "public")
	if err := admin.Exec("CREATE SCHEMA " + schema).Error; err != nil {
		tb.Fatal(err)
	}

	tb.Cleanup(func() { _ = admin.Exec("DROP SCHEMA IF EXISTS " + schema + " CASCADE").Error })

	return connect(tb, host, name, schema+",public")
}

func connect(tb testing.TB, host, name, searchPath string) *gorm.DB {
	tb.Helper()

	port, err := strconv.ParseUint(cmp.Or(os.Getenv("OASUS_POSTGRES__PORT"), "5432"), 10, 16)
	if err != nil {
		tb.Fatal(err)
	}

	dsn := strings.Join([]string{
		"host=" + quote(host), "port=" + strconv.FormatUint(port, 10), "dbname=" + quote(name),
		"user=" + quote(os.Getenv("OASUS_POSTGRES__USER")), "password=" + quote(os.Getenv("OASUS_POSTGRES__PASSWORD")),
		"sslmode=disable", "search_path=" + quote(searchPath), "timezone=UTC", "application_name=oasus-api-test",
	}, " ")

	client, err := postgres.Open(postgres.Config{DSN: dsn})
	if err != nil {
		tb.Fatal(err)
	}

	tb.Cleanup(func() { _ = client.Close() })

	if err := client.Ping(tb.Context()); err != nil {
		tb.Fatal(err)
	}

	return client.DB()
}

func quote(value string) string {
	return "'" + strings.NewReplacer(`\`, `\\`, `'`, `\'`).Replace(value) + "'"
}
