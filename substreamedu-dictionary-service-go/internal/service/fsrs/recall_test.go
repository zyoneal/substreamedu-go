package fsrs

import (
	"testing"
	"time"
)

func TestRecallDoesNotGradeLatency(t *testing.T) {
	run := func(ms int) CardState {
		clock := NewStubClock(anchor)
		e := NewEngine(clock)
		s := CardState{Status: "new", EaseFactor: 2.5}
		for i := 0; i < 4; i++ {
			e.Review(&s, Remember, ms, nil)
			clock.Set(*s.NextRepetitionDate)
		}
		return s
	}
	a, b := run(8000), run(8001)
	if a.Stability != b.Stability || a.EaseFactor != b.EaseFactor {
		t.Fatalf("latency changed memory: %v vs %v", a.Stability, b.Stability)
	}
}

func TestLapseRetainsFullDifficulty(t *testing.T) {
	clock := NewStubClock(anchor)
	e := NewEngine(clock)
	s := CardState{Status: "review", EaseFactor: .75, Interval: 20, Stability: 20, RepetitionLevel: 6}
	e.Review(&s, Forgot, 3000, nil)
	clock.Advance(10 * time.Minute)
	e.Review(&s, Remember, 3000, nil)
	if s.DifficultyScore < .75 || s.EaseFactor > .8 {
		t.Fatalf("forgot difficulty: %+v", s)
	}
}

func TestCalibrateAndSchedule(t *testing.T) {
	samples := make([]Observation, 100)
	for i := range samples {
		samples[i] = Observation{.9, i%2 == 0}
	}
	if Calibrate(samples[:59]) != 1 || Calibrate(samples) >= 1 {
		t.Fatal("cold start or correction")
	}
	for i := range samples[:25] {
		samples[i].Remembered = true
	}
	if Calibrate(samples) != 1 {
		t.Fatal("must improve validation")
	}
	for i := range samples {
		samples[i].Remembered = true
	}
	if Calibrate(samples) <= 1 {
		t.Fatal("missing positive calibration")
	}
	first := anchor.Truncate(time.Hour * 24)
	for _, tc := range []struct{ day, want int }{{5, 2}, {7, 23}, {29, 1}, {30, 60}} {
		s := CardState{}
		result := ReviewResult{NextIntervalDays: 50}
		Schedule(&s, &result, first.AddDate(0, 0, tc.day), &first, 1.2)
		if result.NextIntervalDays != tc.want || !s.NextRepetitionDate.Equal(first.AddDate(0, 0, tc.day+tc.want)) {
			t.Fatal(tc, result)
		}
	}
}
