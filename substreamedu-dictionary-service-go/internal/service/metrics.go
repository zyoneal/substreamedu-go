package service

import (
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
)

var (
	ReviewsTotal	= promauto.NewCounterVec(prometheus.CounterOpts{
		Name:	"substreamedu_reviews_total",
		Help:	"The total number of word reviews processed by the dictionary service",
	}, []string{"rating", "status"})

	SessionDuration	= promauto.NewHistogram(prometheus.HistogramOpts{
		Name:		"substreamedu_session_duration_seconds",
		Help:		"Distribution of time users spend on review sessions",
		Buckets:	prometheus.DefBuckets,
	})

	CardsDueCount	= promauto.NewGauge(prometheus.GaugeOpts{
		Name:	"substreamedu_cards_due_today",
		Help:	"Estimated number of cards due for review across all users",
	})

	DictionaryAdditions	= promauto.NewCounter(prometheus.CounterOpts{
		Name:	"substreamedu_dictionary_additions_total",
		Help:	"The total number of words added to dictionaries",
	})

	LLMRequestsTotal = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "substreamedu_llm_requests_total",
		Help: "Total number of outbound LLM provider requests by provider, model, and status",
	}, []string{"provider", "model", "status"})

	LLMFallbackTotal = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "substreamedu_llm_fallback_total",
		Help: "Total number of LLM provider fallbacks",
	}, []string{"from_provider", "to_provider"})

	LLMTokensTotal = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "substreamedu_llm_tokens_total",
		Help: "Total number of LLM tokens reported by providers",
	}, []string{"provider", "model", "type"})

	LLMLatencySeconds = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name:    "substreamedu_llm_latency_seconds",
		Help:    "Outbound LLM provider call latency in seconds",
		Buckets: []float64{0.25, 0.5, 1, 2, 4, 8, 15, 30},
	}, []string{"provider", "model"})
)
