// Package metrics counts what the program does. Prometheus and other tools can fetch the numbers.
package metrics

import (
	"net/http"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

var (
	requests = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name: "http_request_duration_seconds", Help: "How long the answers to requests took.",
		Buckets: []float64{.01, .05, .1, .25, .5, 1, 2, 5, 10, 30},
	}, []string{"route", "status"})

	upstreamRequests = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "upstream_requests_total", Help: "Requests to Scryfall and MTGJSON. The status is failed without an answer.",
	}, []string{"host", "status"})

	jobRuns = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "job_runs_total", Help: "Runs of the work in the background.",
	}, []string{"name", "result"})
	jobDuration = promauto.NewGaugeVec(prometheus.GaugeOpts{
		Name: "job_last_duration_seconds", Help: "How long the latest run took.",
	}, []string{"name"})
	cardsFrom = promauto.NewGauge(prometheus.GaugeOpts{
		Name: "cards_data_timestamp_seconds", Help: "When Scryfall made the data about cards and prices. 0 without any cards.",
	})

	scans = promauto.NewCounterVec(prometheus.CounterOpts{
		Name: "scans_total", Help: "Photos of cards, by how sure the scanner was.",
	}, []string{"confidence"})
	scanDistance = promauto.NewHistogramVec(prometheus.HistogramOpts{
		Name: "scan_distance_bits", Help: "How many bits of a photo differ from the closest card.",
		Buckets: prometheus.LinearBuckets(10, 4, 15),
	}, []string{"confidence"})
)

// Handler answers all numbers. They are not secret, but they do not belong on the internet either.
func Handler() http.Handler { return promhttp.Handler() }

// Request takes the route instead of the address, because every address would become a number of its own.
func Request(route string, status int, took time.Duration) {
	requests.WithLabelValues(route, strconv.Itoa(status)).Observe(took.Seconds())
}

func Job(name string, err error, took time.Duration) {
	result := "succeeded"
	if err != nil {
		result = "failed"
	}
	jobRuns.WithLabelValues(name, result).Inc()
	jobDuration.WithLabelValues(name).Set(took.Seconds())
}

func CardsFrom(moment time.Time) { cardsFrom.Set(float64(moment.Unix())) }

// Scan takes the distance of the closest card, or a negative one when there was none.
func Scan(confidence string, distance int) {
	scans.WithLabelValues(confidence).Inc()
	if distance >= 0 {
		scanDistance.WithLabelValues(confidence).Observe(float64(distance))
	}
}

// Upstream counts the requests that go through next.
func Upstream(next http.RoundTripper) http.RoundTripper {
	return roundTripper(func(request *http.Request) (*http.Response, error) {
		response, err := next.RoundTrip(request)
		status := "failed"
		if err == nil {
			status = strconv.Itoa(response.StatusCode)
		}
		upstreamRequests.WithLabelValues(request.URL.Host, status).Inc()
		return response, err
	})
}

type roundTripper func(request *http.Request) (*http.Response, error)

func (r roundTripper) RoundTrip(request *http.Request) (*http.Response, error) { return r(request) }

// Pool shows whether requests have to wait for a connection to the database.
func Pool(pool *pgxpool.Pool) {
	promauto.NewGaugeFunc(prometheus.GaugeOpts{
		Name: "db_connections_in_use", Help: "Connections to the database that somebody uses right now.",
	}, func() float64 { return float64(pool.Stat().AcquiredConns()) })
	promauto.NewGaugeFunc(prometheus.GaugeOpts{
		Name: "db_connections_max", Help: "Connections to the database that the program may open.",
	}, func() float64 { return float64(pool.Stat().MaxConns()) })
	promauto.NewCounterFunc(prometheus.CounterOpts{
		Name: "db_connection_wait_seconds_total", Help: "Time that requests have waited for a free connection.",
	}, func() float64 { return pool.Stat().EmptyAcquireWaitTime().Seconds() })
}
