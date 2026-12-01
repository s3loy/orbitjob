package synclab

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"

	"orbitjob-mq-lab/internal/lab"
)

func TestSynchronousCallerWaitsAndCapacityDoesNotBufferTasks(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	var settled atomic.Int32
	c, _ := New(lab.Config{OnSettled: func(lab.Delivery, error) { settled.Add(1) }}, nil, false)
	defer c.Close()
	ready := make(chan struct{})
	entered := make(chan struct{})
	release := make(chan struct{})
	go c.Consume(ctx, "onlyworker", func() { close(ready) }, func(context.Context, lab.Delivery) error { close(entered); <-release; return nil })
	<-ready
	result := make(chan error, 1)
	go func() { result <- c.Publish(ctx, lab.Message{ID: "first"}) }()
	<-entered
	select {
	case <-result:
		t.Fatal("caller returned before processing finished")
	default:
	}
	short, stop := context.WithTimeout(ctx, 30*time.Millisecond)
	defer stop()
	if err := c.Publish(short, lab.Message{ID: "second"}); !errors.Is(err, context.DeadlineExceeded) {
		t.Fatalf("blocked caller did not time out: %v", err)
	}
	if settled.Load() != 0 {
		t.Fatal("unfinished task was settled")
	}
	close(release)
	if err := <-result; err != nil {
		t.Fatal(err)
	}
	if settled.Load() != 1 {
		t.Fatal("expected only the completed task to settle")
	}
}
