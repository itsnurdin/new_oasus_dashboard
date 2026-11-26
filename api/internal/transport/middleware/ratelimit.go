package middleware

import (
	"context"
	"log/slog"
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/apperror"
	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
)

const (
	headerRateLimit          = "RateLimit-Limit"
	headerRateLimitRemaining = "RateLimit-Remaining"
	headerRateLimitReset     = "RateLimit-Reset"
	headerRetryAfter         = "Retry-After"

	messageRateLimited = "Too many requests. Try again in a moment."
	rateWindow         = time.Minute
	// sweepEvery bounds the window map: expired keys are dropped at most once per window.
	sweepEvery = rateWindow
)

// Result is one limiter decision.
type Result struct {
	Allowed    bool
	Limit      int
	Remaining  int
	ResetAfter time.Duration
}

// Limiter is the rate-limit backend, declared here so the middleware is testable; MemoryLimiter is the only one.
type Limiter interface {
	Allow(ctx context.Context, key string, perMinute int) (Result, error)
}

// Policy is one rate-limit tier; PerMinute zero disables it and a nil Key counts per caller address.
type Policy struct {
	Name      string
	PerMinute int
	Key       func(*gin.Context) string
}

// RateGuard holds the limiter and logger every tier shares.
type RateGuard struct {
	limiter Limiter
	logger  *slog.Logger
}

// NewRateGuard returns a guard issuing one middleware per tier; a nil limiter disables every tier.
func NewRateGuard(limiter Limiter, logger *slog.Logger) *RateGuard {
	return &RateGuard{limiter: limiter, logger: logger}
}

// Limit rejects a request once its tier is spent, answering 429 with Retry-After. The probes are exempt.
func (g *RateGuard) Limit(policy Policy) gin.HandlerFunc {
	disabled := g == nil || g.limiter == nil || policy.PerMinute <= 0

	return func(c *gin.Context) {
		if disabled || c.Request.Method == http.MethodOptions || isProbePath(c.Request.URL.Path) {
			c.Next()

			return
		}

		identity := c.ClientIP()
		if policy.Key != nil {
			identity = policy.Key(c)
		}

		result, err := g.limiter.Allow(c.Request.Context(), "rl:"+policy.Name+":"+identity, policy.PerMinute)
		if err != nil {
			// Fail open: an in-process limiter error is a bug, not an attack, and must not take the dashboard down.
			g.logger.LogAttrs(c.Request.Context(), slog.LevelWarn, "rate limit bypassed: limiter failed",
				slog.String("policy", policy.Name), slog.String("error", err.Error()))
			c.Next()

			return
		}

		c.Header(headerRateLimit, strconv.Itoa(result.Limit))
		c.Header(headerRateLimitRemaining, strconv.Itoa(result.Remaining))
		c.Header(headerRateLimitReset, strconv.Itoa(secondsCeil(result.ResetAfter)))

		if !result.Allowed {
			c.Header(headerRetryAfter, strconv.Itoa(max(secondsCeil(result.ResetAfter), 1)))
			abort(c, apperror.TooManyRequests(messageRateLimited))

			return
		}

		c.Next()
	}
}

func secondsCeil(d time.Duration) int {
	if d <= 0 {
		return 0
	}

	return int((d + time.Second - time.Nanosecond) / time.Second)
}

// MemoryLimiter counts requests per key in fixed one-minute windows inside this process. One API replica serves the
// dashboard, so a shared store (mars uses Redis) buys nothing here.
type MemoryLimiter struct {
	now       clock.Clock
	mu        sync.Mutex
	windows   map[string]*window
	lastSweep time.Time
}

type window struct {
	start time.Time
	count int
}

// NewMemoryLimiter returns an empty limiter timed by now; a nil now reads the wall clock.
func NewMemoryLimiter(now clock.Clock) *MemoryLimiter {
	return &MemoryLimiter{now: clock.OrReal(now), windows: map[string]*window{}}
}

// Allow counts one request for key and reports whether it fits in perMinute.
func (l *MemoryLimiter) Allow(_ context.Context, key string, perMinute int) (Result, error) {
	now := l.now()

	l.mu.Lock()
	defer l.mu.Unlock()

	l.sweep(now)

	current, ok := l.windows[key]
	if !ok || now.Sub(current.start) >= rateWindow {
		current = &window{start: now}
		l.windows[key] = current
	}

	current.count++
	reset := rateWindow - now.Sub(current.start)

	return Result{
		Allowed:    current.count <= perMinute,
		Limit:      perMinute,
		Remaining:  max(perMinute-current.count, 0),
		ResetAfter: reset,
	}, nil
}

func (l *MemoryLimiter) sweep(now time.Time) {
	if now.Sub(l.lastSweep) < sweepEvery {
		return
	}

	l.lastSweep = now

	for key, current := range l.windows {
		if now.Sub(current.start) >= rateWindow {
			delete(l.windows, key)
		}
	}
}
