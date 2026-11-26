package clock_test

import (
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"

	"github.com/itsnurdin/new_oasus_dashboard/api/internal/clock"
)

var start = time.Date(2026, time.March, 1, 8, 0, 0, 0, time.UTC)

func TestRealReadsTheWallClock(t *testing.T) {
	t.Parallel()

	before := time.Now()
	read := clock.Real()()
	after := time.Now()

	assert.False(t, read.Before(before), "the clock must not run behind the wall clock")
	assert.False(t, read.After(after), "the clock must not run ahead of the wall clock")
}

func TestSettableMovesOnlyWhenItIsToldTo(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name  string
		move  func(*clock.Settable)
		wantA time.Time
	}{
		{name: "when nothing moves it, it keeps its start", move: func(*clock.Settable) {}, wantA: start},
		{name: "when set, it returns the new time", move: func(s *clock.Settable) { s.Set(start.AddDate(1, 0, 0)) }, wantA: start.AddDate(1, 0, 0)},
		{name: "when advanced, it adds the duration", move: func(s *clock.Settable) { s.Advance(36 * time.Hour) }, wantA: start.Add(36 * time.Hour)},
		{name: "when advanced by a negative duration, it moves back", move: func(s *clock.Settable) { s.Advance(-time.Hour) }, wantA: start.Add(-time.Hour)},
	}

	for _, testCase := range tests {
		t.Run(testCase.name, func(t *testing.T) {
			t.Parallel()

			settable := clock.NewSettable(start)
			testCase.move(settable)

			assert.True(t, settable.Now().Equal(testCase.wantA), testCase.name)
		})
	}
}

func TestSettableClockFollowsTheSettable(t *testing.T) {
	t.Parallel()

	settable := clock.NewSettable(start)
	read := settable.Clock()

	settable.Advance(time.Minute)

	assert.True(t, read().Equal(start.Add(time.Minute)))
}

func TestSettableIsSafeForConcurrentUse(t *testing.T) {
	t.Parallel()

	settable := clock.NewSettable(start)

	var group sync.WaitGroup

	for range 50 {
		group.Go(func() {
			settable.Advance(time.Second)
			_ = settable.Now()
		})
	}

	group.Wait()

	assert.True(t, settable.Now().Equal(start.Add(50*time.Second)))
}

func TestOrRealKeepsAClockAndFillsANilOne(t *testing.T) {
	t.Parallel()

	fixed := func() time.Time { return start }

	assert.True(t, clock.OrReal(fixed)().Equal(start), "a given clock is kept")

	before := time.Now()
	read := clock.OrReal(nil)()

	assert.False(t, read.Before(before), "a nil clock reads the wall clock")
}

func TestFloatingSettableFollowsTheWallClockUntilItIsMoved(t *testing.T) {
	t.Parallel()

	floating := clock.NewFloating()

	before := time.Now()
	read := floating.Now()
	after := time.Now()

	assert.False(t, read.Before(before), "a floating clock reads the wall clock")
	assert.False(t, read.After(after), "a floating clock does not run ahead")

	floating.Set(start)
	assert.True(t, floating.Now().Equal(start), "Set holds the clock")

	floating.Release()

	released := floating.Now()

	assert.False(t, released.Before(before), "Release returns the clock to the wall clock")
}

func TestAdvanceOnAFloatingSettableStartsFromTheWallClock(t *testing.T) {
	t.Parallel()

	floating := clock.NewFloating()

	before := time.Now()

	floating.Advance(24 * time.Hour)

	moved := floating.Now()

	assert.False(t, moved.Before(before.Add(24*time.Hour)), "Advance adds to the wall clock time of the call")
	assert.True(t, moved.Before(time.Now().Add(24*time.Hour+time.Minute)))
}
