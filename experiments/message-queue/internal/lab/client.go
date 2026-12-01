package lab

import (
	"context"
	"errors"
	"time"
)

// Message represents simulated work, never an instruction to the OrbitJob runtime.
type Message struct {
	ID      string `json:"id"`
	SentNS  int64  `json:"sent_ns"`
	ReadyNS int64  `json:"ready_ns,omitempty"`
	WorkMS  int    `json:"work_ms,omitempty"`
	Payload string `json:"payload"`
}

type Delivery struct {
	Message     Message
	Position    string
	Redelivered bool
	ReceivedAt  time.Time
	// WorkHandled is true when an external synchronous worker has already
	// performed the simulated task before the client observes the delivery.
	WorkHandled bool
}

// A nil Handler result permits acknowledgment. An error stops that consumer
// without acknowledging the delivery. It does not undo application effects.
type Handler func(context.Context, Delivery) error

type Config struct {
	Context context.Context
	URL     string
	Name    string
	// OnSettled observes the local acknowledgment/commit call result. RabbitMQ
	// basic.ack has no separate broker response; this is not a universal fsync boundary.
	OnSettled func(Delivery, error)
}

func (c Config) Settled(d Delivery, err error) {
	if c.OnSettled != nil {
		c.OnSettled(d, err)
	}
}

type Client interface {
	Setup(context.Context) error
	Publish(context.Context, Message) error
	// Consume calls ready once the consumer can receive work. Each invocation
	// owns its session and processes deliveries serially until canceled or failed.
	Consume(ctx context.Context, worker string, ready func(), handle Handler) error
	Close() error
}

// ErrUnacked intentionally simulates a handler failure before acknowledgment.
var ErrUnacked = errors.New("simulated failure before acknowledgment")
