package config

import (
	"encoding/json"
	"fmt"
	"log/slog"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// placeholderPassword is a test value, not a credential.
const placeholderPassword = "test-only-placeholder"

func minimal(extra ...string) []string {
	return append([]string{
		"OASUS_ENVIRONMENT=development",
		"OASUS_POSTGRES__HOST=db",
		"OASUS_POSTGRES__NAME=forex",
		"OASUS_POSTGRES__USER=reader",
		"OASUS_POSTGRES__PASSWORD=" + placeholderPassword,
	}, extra...)
}

func TestLoadAppliesDefaults(t *testing.T) {
	t.Parallel()

	configuration, err := Load(minimal())
	require.NoError(t, err)

	assert.Equal(t, uint16(8080), configuration.HTTP.Port)
	assert.Equal(t, slog.LevelInfo, configuration.Log.Level)
	assert.Equal(t, uint16(5432), configuration.Postgres.Port)
	assert.Equal(t, "public", configuration.Postgres.Schema)
	assert.Equal(t, SSLMode("prefer"), configuration.Postgres.SSLMode)
	assert.Equal(t, 600, configuration.RateLimit.GlobalPerMin)
	assert.Empty(t, configuration.Pipeline.RowsDir)
	assert.False(t, configuration.Pipeline.AllColumns)
	assert.Equal(t, ":8080", configuration.HTTP.Address())
}

func TestLoadReadsOverrides(t *testing.T) {
	t.Parallel()

	configuration, err := Load(minimal(
		"OASUS_HTTP__PORT=9090", "OASUS_LOG__LEVEL=debug", "OASUS_PIPELINE__ROWS_DIR=/data/rows",
		"OASUS_PIPELINE__ALL_COLUMNS=true", "OASUS_RATELIMIT__GLOBAL_PER_MIN=0", "OASUS_HTTP__TRUSTED_PROXIES=10.0.0.0/8,172.16.0.0/12",
	))
	require.NoError(t, err)

	assert.Equal(t, uint16(9090), configuration.HTTP.Port)
	assert.Equal(t, slog.LevelDebug, configuration.Log.Level)
	assert.Equal(t, "/data/rows", configuration.Pipeline.RowsDir)
	assert.True(t, configuration.Pipeline.AllColumns)
	assert.Zero(t, configuration.RateLimit.GlobalPerMin)
	assert.Equal(t, []string{"10.0.0.0/8", "172.16.0.0/12"}, configuration.HTTP.TrustedProxies)
}

func TestLoadRejects(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name    string
		environ []string
		want    string
	}{
		{"when the password is missing, names it", []string{
			"OASUS_ENVIRONMENT=development", "OASUS_POSTGRES__HOST=db", "OASUS_POSTGRES__NAME=forex", "OASUS_POSTGRES__USER=reader",
		}, "OASUS_POSTGRES__PASSWORD"},
		{"when a blank password line is present, still refuses", minimal("OASUS_POSTGRES__PASSWORD="), "OASUS_POSTGRES__PASSWORD"},
		{"when an unknown grouped key is set, refuses it", minimal("OASUS_HTTP__PROT=1"), "OASUS_HTTP__PROT"},
		{"when the environment is unknown, refuses it", minimal("OASUS_ENVIRONMENT=staging"), "invalid environment"},
		{"when the sslmode is unknown, refuses it", minimal("OASUS_POSTGRES__SSLMODE=maybe"), "invalid sslmode"},
		{"when the schema is not an identifier, refuses it", minimal("OASUS_POSTGRES__SCHEMA=forex;drop"), "OASUS_POSTGRES__SCHEMA"},
		{"when the rate limit is off in production, refuses it", minimal("OASUS_ENVIRONMENT=production", "OASUS_RATELIMIT__GLOBAL_PER_MIN=0"), "positive in production"},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()

			_, err := Load(test.environ)
			require.Error(t, err)
			assert.Contains(t, err.Error(), test.want)
		})
	}
}

func TestLoadIgnoresUngroupedOASUSNames(t *testing.T) {
	t.Parallel()

	_, err := Load(minimal("OASUS_ROOT=../new_main_crypto"))
	require.NoError(t, err)
}

func TestSecretNeverPrints(t *testing.T) {
	t.Parallel()

	secret := Secret(placeholderPassword)
	encoded, err := json.Marshal(struct{ P Secret }{secret})
	require.NoError(t, err)

	for _, rendered := range []string{fmt.Sprint(secret), fmt.Sprintf("%#v", secret), string(encoded)} {
		assert.NotContains(t, rendered, placeholderPassword)
	}

	assert.Equal(t, placeholderPassword, secret.Reveal())
}

func TestDSNQuotesValuesAndPinsTheSession(t *testing.T) {
	t.Parallel()

	postgres := Postgres{Host: "db", Port: 5432, Name: "forex", User: "o'reader", Password: Secret(`a b\c`), Schema: "forex", SSLMode: "disable"}
	dsn := postgres.DSN()

	assert.Contains(t, dsn, `user='o\'reader'`)
	assert.Contains(t, dsn, `password='a b\\c'`)
	assert.Contains(t, dsn, "search_path='forex,public'")
	assert.Contains(t, dsn, "timezone=UTC")
	assert.Contains(t, dsn, "sslmode=disable")
}

func TestDSNSearchPathHasNoDuplicateForPublic(t *testing.T) {
	t.Parallel()

	postgres := Postgres{Host: "db", Port: 5432, Name: "forex", User: "reader", Password: Secret("x"), Schema: "public", SSLMode: "disable"}

	assert.Contains(t, postgres.DSN(), "search_path='public'")
}

func TestBehaviourFollowsEnvironment(t *testing.T) {
	t.Parallel()

	assert.Equal(t, Behaviour{RelaxSecurityHeaders: true, ServeAPIDocs: true}, Development.Behaviour())
	assert.Equal(t, Behaviour{}, Production.Behaviour())
}
