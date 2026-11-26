package config

import "log/slog"

const redacted = "[REDACTED]"

// Secret redacts itself on every accidental output path; Reveal it only at the point of use.
type Secret string

// String redacts %s and %v.
func (Secret) String() string { return redacted }

// GoString redacts %#v.
func (Secret) GoString() string { return redacted }

// LogValue redacts structured logs.
func (Secret) LogValue() slog.Value { return slog.StringValue(redacted) }

// MarshalText redacts encoding/json and every other text encoder.
func (Secret) MarshalText() ([]byte, error) { return []byte(redacted), nil }

// UnmarshalText stores the raw value.
func (s *Secret) UnmarshalText(text []byte) error {
	*s = Secret(text)

	return nil
}

// Reveal returns the raw value.
func (s Secret) Reveal() string { return string(s) }
