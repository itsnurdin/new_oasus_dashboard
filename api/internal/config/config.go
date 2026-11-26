// Package config loads OASUS API configuration from OASUS_ environment variables; each group's file holds its defaults.
package config

import (
	"maps"

	"github.com/caarlos0/env/v11"
)

const envPrefix = "OASUS_"

// Config is the whole process configuration. Only cmd/server reads it.
type Config struct {
	Environment Environment `env:"ENVIRONMENT,required"`
	HTTP        HTTP        `envPrefix:"HTTP__"`
	Log         Log         `envPrefix:"LOG__"`
	Postgres    Postgres    `envPrefix:"POSTGRES__"`
	Pipeline    Pipeline    `envPrefix:"PIPELINE__"`
	RateLimit   RateLimit   `envPrefix:"RATELIMIT__"`
}

// Load parses environ, refuses unknown OASUS_ keys, and reports every broken rule at once.
func Load(environ []string) (Config, error) {
	if err := rejectUnknown(env.ToMap(environ)); err != nil {
		return Config{}, err
	}

	configuration, err := Parse[Config](envPrefix, environ)
	if err != nil {
		return Config{}, err
	}

	if err := configuration.validate(); err != nil {
		return Config{}, err
	}

	return configuration, nil
}

// Parse loads one group under prefix with the same tags and no cross-group rules.
func Parse[T any](prefix string, environ []string) (T, error) {
	return env.ParseAsWithOptions[T](env.Options{Prefix: prefix, Environment: nonEmpty(environ)})
}

// nonEmpty drops blank variables so an empty template line never overrides a default.
func nonEmpty(environ []string) map[string]string {
	variables := env.ToMap(environ)
	maps.DeleteFunc(variables, func(_, value string) bool { return value == "" })

	return variables
}
