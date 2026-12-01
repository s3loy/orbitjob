// Package synclab provides synchronous baselines without a message broker.
package synclab

import (
	"context"
	"errors"
	"sync"
	"time"

	"orbitjob-mq-lab/internal/lab"
)

type session struct {
	name   string
	ctx    context.Context
	handle lab.Handler
}

type client struct {
	cfg         lab.Config
	process     func(context.Context, lab.Message) (lab.Message, error)
	workHandled bool
	available   chan session
	closed      chan struct{}
	closeOnce   sync.Once
}

// New bounds synchronous processing by registered worker slots. Only idle
// handlers are stored; task messages are never buffered in this client.
func New(cfg lab.Config, process func(context.Context, lab.Message) (lab.Message, error), workHandled bool) (lab.Client, error) {
	return &client{cfg: cfg, process: process, workHandled: workHandled, available: make(chan session, 4), closed: make(chan struct{})}, nil
}

func (c *client) Setup(ctx context.Context) error { return ctx.Err() }

func (c *client) Publish(ctx context.Context, m lab.Message) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	var s session
	select {
	case s = <-c.available:
	case <-ctx.Done():
		return ctx.Err()
	case <-c.closed:
		return errors.New("synchronous client closed")
	}
	defer func() { c.available <- s }()
	if err := s.ctx.Err(); err != nil {
		return err
	}
	if c.process != nil {
		var err error
		m, err = c.process(ctx, m)
		if err != nil {
			return err
		}
	}
	d := lab.Delivery{Message: m, Position: s.name, ReceivedAt: time.Now(), WorkHandled: c.workHandled}
	// This executes in the caller's goroutine; Publish returns after the handler.
	if err := s.handle(ctx, d); err != nil {
		return err
	}
	c.cfg.Settled(d, nil)
	return nil
}

func (c *client) Consume(ctx context.Context, worker string, ready func(), handle lab.Handler) error {
	select {
	case c.available <- session{worker, ctx, handle}:
	case <-ctx.Done():
		return nil
	case <-c.closed:
		return errors.New("synchronous client closed")
	}
	ready()
	select {
	case <-ctx.Done():
		return nil
	case <-c.closed:
		return nil
	}
}

func (c *client) Close() error { c.closeOnce.Do(func() { close(c.closed) }); return nil }
