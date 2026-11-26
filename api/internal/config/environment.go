package config

import "fmt"

// Environment names the deployment; validate gates the fail-closed rules on it.
type Environment string

// The known environments. OASUS has no staging VM.
const (
	Development Environment = "development"
	Production  Environment = "production"
)

// UnmarshalText accepts only the known environments.
func (e *Environment) UnmarshalText(text []byte) error {
	switch value := Environment(text); value {
	case Development, Production:
		*e = value

		return nil
	default:
		return fmt.Errorf("invalid environment %q: must be development or production", value)
	}
}

// IsDev reports whether this is the development environment.
func (e Environment) IsDev() bool {
	return e == Development
}

// Behaviour is every switch development flips, listed in one place.
type Behaviour struct {
	RelaxSecurityHeaders bool
	ServeAPIDocs         bool
}

// Behaviour derives the development-only switches from the environment.
func (e Environment) Behaviour() Behaviour {
	development := e.IsDev()

	return Behaviour{
		RelaxSecurityHeaders: development,
		ServeAPIDocs:         development,
	}
}
