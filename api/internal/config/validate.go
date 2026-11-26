package config

import (
	"errors"
	"regexp"
)

var schemaPattern = regexp.MustCompile(`^[a-z_][a-z0-9_]{0,62}$`)

// validate reports every rule the parsed values break, joined.
func (c Config) validate() error {
	return errors.Join(
		check(c.HTTP.Port != 0, "OASUS_HTTP__PORT must not be 0"),
		check(c.Postgres.Port != 0, "OASUS_POSTGRES__PORT must not be 0"),
		check(schemaPattern.MatchString(c.Postgres.Schema), "OASUS_POSTGRES__SCHEMA must be a lower-case SQL identifier"),
		check(c.RateLimit.GlobalPerMin >= 0, "OASUS_RATELIMIT__GLOBAL_PER_MIN must not be negative"),
		check(c.Environment.IsDev() || c.RateLimit.GlobalPerMin > 0, "OASUS_RATELIMIT__GLOBAL_PER_MIN must be positive in production"),
	)
}

func check(ok bool, message string) error {
	if ok {
		return nil
	}

	return errors.New(message)
}
