package config

import (
	"os"
	"regexp"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestEnvExampleListsEveryKey(t *testing.T) {
	t.Parallel()

	known, err := knownKeys()
	require.NoError(t, err)

	template, err := os.ReadFile("../../.env.example")
	require.NoError(t, err)

	listed := map[string]bool{}
	for _, match := range regexp.MustCompile(`(?m)^(OASUS_[A-Z0-9_]+)=`).FindAllStringSubmatch(string(template), -1) {
		listed[match[1]] = true
	}

	assert.Equal(t, known, listed, ".env.example must list exactly the keys Config declares")
}

func TestEnvExampleHoldsNoSecretValue(t *testing.T) {
	t.Parallel()

	template, err := os.ReadFile("../../.env.example")
	require.NoError(t, err)

	assert.Regexp(t, `(?m)^OASUS_POSTGRES__PASSWORD=$`, string(template), "the password line must stay empty")
}
