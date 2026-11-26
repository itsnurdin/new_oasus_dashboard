// Package clock is the only place that reads the wall clock (COD-05). Every other package takes a Clock.
package clock

import (
	"sync"
	"time"
)

// Clock returns the current time. A module takes it in its Dependencies.
type Clock = func() time.Time

// Real returns the wall clock. oasus-server uses it.
func Real() Clock {
	return time.Now
}

// Settable is a clock that a seeder moves. Only tests create one; the API has no seeder.
type Settable struct {
	mu   sync.Mutex
	now  time.Time
	held bool
}

// NewSettable returns a clock that starts at start and stays there until it is moved.
func NewSettable(start time.Time) *Settable {
	return &Settable{now: start, held: true}
}

// NewFloating returns a clock that reads the wall clock until Set or Advance moves it, and again after Release.
func NewFloating() *Settable {
	return &Settable{}
}

// Now returns the current time of the clock.
func (s *Settable) Now() time.Time {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.held {
		return time.Now()
	}

	return s.now
}

// Set moves the clock to at and holds it there.
func (s *Settable) Set(at time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.now = at
	s.held = true
}

// Advance moves the clock forward by duration, from the wall clock when it floats. A negative duration moves it back.
func (s *Settable) Advance(duration time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()

	if !s.held {
		s.now = time.Now()
		s.held = true
	}

	s.now = s.now.Add(duration)
}

// Release returns the clock to the wall clock.
func (s *Settable) Release() {
	s.mu.Lock()
	defer s.mu.Unlock()

	s.held = false
}

// Clock returns the method value that modules take as their Clock.
func (s *Settable) Clock() Clock {
	return s.Now
}

// OrReal returns now, or the wall clock when now is nil. A module's constructor uses it so that a nil Clock in Dependencies reads the wall clock while old code migrates.
func OrReal(now Clock) Clock {
	if now == nil {
		return Real()
	}

	return now
}
