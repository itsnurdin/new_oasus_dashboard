package config

import (
	"fmt"
	"slices"
	"strings"

	"github.com/caarlos0/env/v11"
)

// rejectUnknown refuses an OASUS_<GROUP>__ key no field declares; an OASUS_ name without "__" is not config.
func rejectUnknown(variables map[string]string) error {
	known, err := knownKeys()
	if err != nil {
		return err
	}

	var unknown []string

	for key := range variables {
		if strings.HasPrefix(key, envPrefix) && strings.Contains(key, "__") && !known[key] {
			unknown = append(unknown, key)
		}
	}

	if len(unknown) == 0 {
		return nil
	}

	slices.Sort(unknown)

	return fmt.Errorf("unknown configuration variables (remove them): %s", strings.Join(unknown, ", "))
}

// knownKeys lists every variable Config declares.
func knownKeys() (map[string]bool, error) {
	params, err := env.GetFieldParamsWithOptions(&Config{}, env.Options{Prefix: envPrefix})
	if err != nil {
		return nil, fmt.Errorf("listing configuration keys: %w", err)
	}

	known := make(map[string]bool, len(params))
	for _, param := range params {
		known[param.Key] = true
	}

	return known, nil
}
