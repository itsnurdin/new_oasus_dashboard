package memcache

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
)

func TestCacheExpiresAfterTheTTL(t *testing.T) {
	t.Parallel()

	now := time.Date(2026, 9, 8, 2, 55, 0, 0, time.UTC)
	cache := New[string](2*time.Minute, func() time.Time { return now })

	_, ok := cache.Get("crypto_test:newyork")
	assert.False(t, ok)

	cache.Set("crypto_test:newyork", "body")

	value, ok := cache.Get("crypto_test:newyork")
	assert.True(t, ok)
	assert.Equal(t, "body", value)

	now = now.Add(2 * time.Minute)
	_, ok = cache.Get("crypto_test:newyork")
	assert.False(t, ok, "an entry is gone exactly at its TTL")
}

func TestZeroTTLCachesNothing(t *testing.T) {
	t.Parallel()

	cache := New[int](0, nil)
	cache.Set("k", 1)

	_, ok := cache.Get("k")
	assert.False(t, ok)
}
