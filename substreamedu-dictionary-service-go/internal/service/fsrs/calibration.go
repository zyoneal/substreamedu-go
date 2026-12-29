// Package fsrs schedules vocabulary reviews from binary recall outcomes.
package fsrs

import (
	"math"
	"time"
)

// Observation records a prediction made before an unassisted, delayed answer.
// Predicted is the baseline, so fitting does not feed prior adjustments back in.
type Observation struct {
	Predicted  float64
	Remembered bool
}

// ScaledRecall stretches a forgetting curve's time axis, leaving the stored stability intact.
func ScaledRecall(p, scale float64) float64 {
	return math.Pow(1+(math.Pow(p, 1/Decay)-1)/scale, Decay)
}

// Calibrate uses up to 200 newest-first observations in one direction.
// Require 40 training examples and an independent recent block of at least
// 20. Prefer no change when validation gains are small or inconclusive.
func Calibrate(history []Observation) float64 {
	if len(history) < 60 {
		return 1
	}
	validation := max(20, len(history)/4)
	loss := func(data []Observation, scale float64) float64 {
		sum := 0.0
		for _, sample := range data {
			p := ScaledRecall(sample.Predicted, scale)
			if !sample.Remembered {
				p = 1 - p
			}
			sum -= math.Log(math.Max(1e-6, p))
		}
		return sum / float64(len(data))
	}
	train, test := history[validation:], history[:validation]
	best := 1.0
	for _, scale := range []float64{.9, 1.1, .8, 1.2} {
		if loss(train, scale) < loss(train, best) {
			best = scale
		}
	}
	if loss(test, best)+.001 < loss(test, 1) {
		return best
	}
	return 1
}

// Schedule keeps the model's stability separate from calendar checkpoints.
// Only new graduations have a known anchor. Never invent dates for old cards.
func Schedule(state *CardState, result *ReviewResult, today time.Time, first *time.Time, scale float64) {
	if result.NextIntervalDays <= 0 {
		return
	}
	day := time.Date(today.Year(), today.Month(), today.Day(), 0, 0, 0, 0, time.UTC)
	days := result.NextIntervalDays
	if days > 1 {
		days = max(1, min(MaxIntervalDays, int(math.Round(float64(days)*scale))))
	}
	if first != nil {
		for _, h := range []int{7, 30} {
			remaining := int(first.AddDate(0, 0, h).Sub(day).Hours() / 24)
			if remaining > 0 {
				days = min(days, remaining)
			}
		}
	}
	due := day.AddDate(0, 0, days)
	result.NextIntervalDays = days
	state.NextRepetitionDate = &due
}
