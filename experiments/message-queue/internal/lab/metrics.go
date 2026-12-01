package lab

import (
	"fmt"
	"math"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type Percentiles struct {
	P50 float64 `json:"p50"`
	P95 float64 `json:"p95"`
	P99 float64 `json:"p99"`
}

func Distribution(values []float64) Percentiles {
	if len(values) == 0 {
		return Percentiles{}
	}
	v := append([]float64(nil), values...)
	sort.Float64s(v)
	q := func(p float64) float64 { return v[int(math.Ceil(p*float64(len(v))))-1] }
	return Percentiles{q(.50), q(.95), q(.99)}
}

type Result struct {
	Broker          string         `json:"broker"`
	Name            string         `json:"name"`
	Count           int            `json:"expected"`
	PayloadBytes    int            `json:"payload_bytes"`
	Publishers      int            `json:"publishers"`
	Consumers       int            `json:"consumers"`
	WorkMS          int            `json:"work_ms"`
	PublishBoundary string         `json:"publish_boundary,omitempty"`
	ReceiveBoundary string         `json:"receive_boundary,omitempty"`
	ElapsedSeconds  float64        `json:"elapsed_seconds"`
	UniquePerSecond float64        `json:"unique_settled_per_second"`
	Published       int            `json:"published_confirmed"`
	Settled         int            `json:"unique_settled"`
	Missing         int            `json:"missing"`
	Duplicates      int            `json:"duplicate_deliveries"`
	Unexpected      int            `json:"unexpected_or_corrupt"`
	PublishErrors   int            `json:"publish_errors_or_unknown"`
	SettleErrors    int            `json:"settle_call_errors"`
	Workers         map[string]int `json:"deliveries_per_worker"`
	PublishMS       Percentiles    `json:"publish_confirm_ms"`
	ReceiveMS       Percentiles    `json:"end_to_end_receive_ms"`
	SettleMS        Percentiles    `json:"receive_to_settle_call_ms"`
	CompleteMS      Percentiles    `json:"end_to_end_complete_ms"`
	BatchCompleteMS Percentiles    `json:"batch_ready_to_complete_ms"`
	Success         bool           `json:"success"`
	Error           string         `json:"error,omitempty"`
}

type Tracker struct {
	mu                                                             sync.Mutex
	prefix                                                         string
	count                                                          int
	payload                                                        string
	seen                                                           map[string]int
	settled                                                        map[string]bool
	workers                                                        map[string]int
	publishMS, receiveMS, settleMS, completeMS, batchCompleteMS    []float64
	readyNS                                                        atomic.Int64
	published, publishErrors, settleErrors, unexpected, duplicates int
	done                                                           chan struct{}
	doneOnce                                                       sync.Once
}

func NewTracker(prefix string, count, bytes int) *Tracker {
	return &Tracker{prefix: prefix, count: count, payload: strings.Repeat("x", bytes), seen: map[string]int{}, settled: map[string]bool{}, workers: map[string]int{}, done: make(chan struct{})}
}

func (t *Tracker) Message(i int, workMS int) Message {
	return Message{ID: fmt.Sprintf("%s-%06d", t.prefix, i), SentNS: time.Now().UnixNano(), ReadyNS: t.readyNS.Load(), WorkMS: workMS, Payload: t.payload}
}

// SetBatchReady records when the finite batch becomes available, including
// tasks that synchronous callers have not yet been able to submit.
func (t *Tracker) SetBatchReady(at time.Time) { t.readyNS.Store(at.UnixNano()) }

func (t *Tracker) Published(start time.Time, err error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if err != nil {
		t.publishErrors++
		return
	}
	t.published++
	t.publishMS = append(t.publishMS, float64(time.Since(start))/float64(time.Millisecond))
}

func (t *Tracker) Receive(worker string, d Delivery) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	var seq int
	n, err := fmt.Sscanf(d.Message.ID, t.prefix+"-%06d", &seq)
	if err != nil || n != 1 || seq < 0 || seq >= t.count || d.Message.ID != fmt.Sprintf("%s-%06d", t.prefix, seq) || d.Message.Payload != t.payload || d.Message.SentNS <= 0 {
		t.unexpected++
		return fmt.Errorf("unexpected identity or corrupt payload: %q", d.Message.ID)
	}
	t.seen[d.Message.ID]++
	if t.seen[d.Message.ID] > 1 {
		t.duplicates++
	}
	t.workers[worker]++
	now := time.Now()
	t.receiveMS = append(t.receiveMS, float64(now.UnixNano()-d.Message.SentNS)/float64(time.Millisecond))
	return nil
}

func (t *Tracker) Settled(d Delivery, err error) {
	t.mu.Lock()
	defer t.mu.Unlock()
	if err != nil {
		t.settleErrors++
		return
	}
	if d.ReceivedAt.IsZero() || t.seen[d.Message.ID] == 0 {
		t.unexpected++
		return
	}
	t.settleMS = append(t.settleMS, float64(time.Since(d.ReceivedAt))/float64(time.Millisecond))
	t.completeMS = append(t.completeMS, float64(time.Now().UnixNano()-d.Message.SentNS)/float64(time.Millisecond))
	if d.Message.ReadyNS > 0 {
		t.batchCompleteMS = append(t.batchCompleteMS, float64(time.Now().UnixNano()-d.Message.ReadyNS)/float64(time.Millisecond))
	}
	t.settled[d.Message.ID] = true
	if len(t.settled) == t.count {
		t.doneOnce.Do(func() { close(t.done) })
	}
}

func (t *Tracker) Done() <-chan struct{} { return t.done }

func (t *Tracker) Result() Result {
	t.mu.Lock()
	defer t.mu.Unlock()
	workers := make(map[string]int, len(t.workers))
	for k, v := range t.workers {
		workers[k] = v
	}
	return Result{Count: t.count, PayloadBytes: len(t.payload), Published: t.published, Settled: len(t.settled), Missing: t.count - len(t.settled), Duplicates: t.duplicates, Unexpected: t.unexpected, PublishErrors: t.publishErrors, SettleErrors: t.settleErrors, Workers: workers, PublishMS: Distribution(t.publishMS), ReceiveMS: Distribution(t.receiveMS), SettleMS: Distribution(t.settleMS), CompleteMS: Distribution(t.completeMS), BatchCompleteMS: Distribution(t.batchCompleteMS)}
}
