package config

import (
	"fmt"
	"log/slog"
	"strconv"
	"strings"
)

// HTTP holds the listener and the proxy trust list.
type HTTP struct {
	Port uint16 `env:"PORT" envDefault:"8080"`
	// TrustedProxies lists the CIDRs whose X-Forwarded-For is believed (the web BFF on the compose network); empty trusts none.
	TrustedProxies []string `env:"TRUSTED_PROXIES"`
}

// Address is the http.Server listen address.
func (h HTTP) Address() string { return ":" + strconv.Itoa(int(h.Port)) }

// Log holds the minimum level emitted; slog.Level parses debug, info, warn and error.
type Log struct {
	Level slog.Level `env:"LEVEL" envDefault:"info"`
}

// Postgres holds the read-only connection to the dashboard database (table sst and the *_result tables).
type Postgres struct {
	Host     string  `env:"HOST,required"`
	Port     uint16  `env:"PORT" envDefault:"5432"`
	Name     string  `env:"NAME,required"`
	User     string  `env:"USER,required"`
	Password Secret  `env:"PASSWORD,required"`
	Schema   string  `env:"SCHEMA" envDefault:"public"`
	SSLMode  SSLMode `env:"SSLMODE" envDefault:"prefer"`
}

// DSN builds the libpq key/value connection string, revealing the password only here. The session runs in UTC and
// searches Schema first, then public (the VM table is sst in database forex, schema public).
func (p Postgres) DSN() string {
	return strings.Join([]string{
		"host=" + quote(p.Host),
		"port=" + strconv.Itoa(int(p.Port)),
		"dbname=" + quote(p.Name),
		"user=" + quote(p.User),
		"password=" + quote(p.Password.Reveal()),
		"sslmode=" + string(p.SSLMode),
		"search_path=" + quote(p.searchPath()),
		"timezone=UTC",
		"application_name=oasus-api",
	}, " ")
}

// searchPath is Schema, then public unless Schema already is public.
func (p Postgres) searchPath() string {
	if p.Schema == "public" {
		return "public"
	}
	return p.Schema + ",public"
}

// quote wraps a libpq key/value value in single quotes, escaping backslash and quote.
func quote(value string) string {
	return "'" + strings.NewReplacer(`\`, `\\`, `'`, `\'`).Replace(value) + "'"
}

// SSLMode is a libpq sslmode; parsing refuses anything else.
type SSLMode string

// UnmarshalText accepts only the libpq modes.
func (m *SSLMode) UnmarshalText(text []byte) error {
	switch value := SSLMode(text); value {
	case "disable", "prefer", "require", "verify-ca", "verify-full":
		*m = value

		return nil
	default:
		return fmt.Errorf("invalid sslmode %q: must be disable, prefer, require, verify-ca or verify-full", value)
	}
}

// Pipeline holds the read-only folder of the six B CSVs ({chart}_V5_maincrypto.csv).
type Pipeline struct {
	// RowsDir empty disables the Pipeline Data endpoints (they answer empty lists, like the FastAPI with a missing folder).
	RowsDir string `env:"ROWS_DIR"`
	// AllColumns returns every CSV column after the 13 display columns (FastAPI PIPELINE_ALL_COLUMNS=1).
	AllColumns bool `env:"ALL_COLUMNS" envDefault:"false"`
}

// RateLimit holds the one global per-address tier; zero turns it off.
type RateLimit struct {
	GlobalPerMin int `env:"GLOBAL_PER_MIN" envDefault:"600"`
}
