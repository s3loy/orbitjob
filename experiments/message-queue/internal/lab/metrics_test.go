package lab

import (
	"testing"
	"time"
)

func TestTrackerDoesNotCountDuplicateAsMissingIdentity(t *testing.T) {
	tr := NewTracker("test", 2, 8)
	d := Delivery{Message: tr.Message(0, 0), ReceivedAt: time.Now()}
	for range 2 {
		if err := tr.Receive("a", d); err != nil {
			t.Fatal(err)
		}
		tr.Settled(d, nil)
	}
	r := tr.Result()
	if r.Settled != 1 || r.Missing != 1 || r.Duplicates != 1 {
		t.Fatalf("duplicate hid missing message: %+v", r)
	}
	select {
	case <-tr.Done():
		t.Fatal("completed without the second identity")
	default:
	}
	bad := Delivery{Message: tr.Message(1, 0)}
	bad.Message.Payload = "corrupt"
	if err := tr.Receive("b", bad); err == nil {
		t.Fatal("accepted corrupt payload")
	}
	if tr.Result().Unexpected != 1 {
		t.Fatal("missing corruption counter")
	}
}

func TestDistributionNearestRank(t *testing.T) {
	d := Distribution([]float64{100, 1, 5, 2, 3})
	if d.P50 != 3 || d.P95 != 100 || d.P99 != 100 {
		t.Fatalf("unexpected percentiles: %+v", d)
	}
}

func TestConcurrentRedeliveryKeepsEachDeliveryClock(t *testing.T) {
	tr := NewTracker("clock", 1, 8)
	first := Delivery{Message: tr.Message(0, 0), ReceivedAt: time.Now().Add(-100 * time.Millisecond)}
	second := Delivery{Message: first.Message, ReceivedAt: time.Now().Add(-10 * time.Millisecond)}
	if err := tr.Receive("a", first); err != nil {
		t.Fatal(err)
	}
	if err := tr.Receive("b", second); err != nil {
		t.Fatal(err)
	}
	tr.Settled(first, nil)
	tr.Settled(second, nil)
	r := tr.Result()
	if r.SettleMS.P95 < 80 || r.Settled != 1 || r.Duplicates != 1 {
		t.Fatalf("delivery clocks were merged: %+v", r)
	}
}

func TestCompletionLatencyIncludesWorkBeforeDeliveryObservation(t *testing.T) {
	tr := NewTracker("complete", 1, 8)
	m := tr.Message(0, 0)
	m.SentNS = time.Now().Add(-100 * time.Millisecond).UnixNano()
	d := Delivery{Message: m, ReceivedAt: time.Now()}
	if err := tr.Receive("worker", d); err != nil {
		t.Fatal(err)
	}
	tr.Settled(d, nil)
	r := tr.Result()
	if r.CompleteMS.P99 < 90 || r.SettleMS.P99 > 50 {
		t.Fatalf("wrong completion timing boundary: %+v", r)
	}
}
