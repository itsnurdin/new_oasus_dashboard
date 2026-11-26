// Package memcache is an in-process TTL cache. It replaces the FastAPI Redis cache (TTL 120 s, keys crypto_test:{tz}
// and pair:{name}:{limit}); one API replica serves the dashboard, so nothing needs a shared store (D14).
package memcache

import (
	"sync"
	"time"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
)

// maxEntries bounds the map; the key space is small (3 timezones, 12 pairs x 1000 limits at worst).
const maxEntries = 4096

// Cache maps a key to a value until its TTL passes.
type Cache[V any] struct {
	ttl     time.Duration
	now     clock.Clock
	mu      sync.Mutex
	entries map[string]entry[V]
}

type entry[V any] struct {
	value   V
	expires time.Time
}

// New returns an empty cache whose entries live ttl; a nil now reads the wall clock, a ttl of zero caches nothing.
func New[V any](ttl time.Duration, now clock.Clock) *Cache[V] {
	return &Cache[V]{ttl: ttl, now: clock.OrReal(now), entries: map[string]entry[V]{}}
}

// Get returns the live value of key.
func (c *Cache[V]) Get(key string) (V, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()

	found, ok := c.entries[key]
	if !ok || !c.now().Before(found.expires) {
		var zero V

		return zero, false
	}

	return found.value, true
}

// Set stores value under key for the TTL.
func (c *Cache[V]) Set(key string, value V) {
	if c.ttl <= 0 {
		return
	}

	c.mu.Lock()
	defer c.mu.Unlock()

	now := c.now()

	if len(c.entries) >= maxEntries {
		for existing, found := range c.entries {
			if !now.Before(found.expires) {
				delete(c.entries, existing)
			}
		}

		if len(c.entries) >= maxEntries {
			c.entries = map[string]entry[V]{}
		}
	}

	c.entries[key] = entry[V]{value: value, expires: now.Add(c.ttl)}
}
