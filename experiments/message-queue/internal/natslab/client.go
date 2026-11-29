package natslab

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/nats-io/nats.go"
	"github.com/nats-io/nats.go/jetstream"
	"orbitjob-mq-lab/internal/lab"
)

type client struct {
	cfg  lab.Config
	conn *nats.Conn
	js   jetstream.JetStream
}

func New(cfg lab.Config) (lab.Client, error) {
	nc, err := nats.Connect(cfg.URL, nats.Timeout(5*time.Second), nats.NoReconnect())
	if err != nil {
		return nil, err
	}
	js, err := jetstream.New(nc)
	if err != nil {
		nc.Close()
		return nil, err
	}
	return &client{cfg, nc, js}, nil
}

func (c *client) Setup(ctx context.Context) error {
	s, err := c.js.CreateOrUpdateStream(ctx, jetstream.StreamConfig{
		Name: c.cfg.Name, Subjects: []string{c.cfg.Name}, Storage: jetstream.FileStorage, Replicas: 1,
		Retention: jetstream.WorkQueuePolicy, MaxBytes: 512 * 1024 * 1024,
	})
	if err != nil {
		return err
	}
	_, err = s.CreateOrUpdateConsumer(ctx, jetstream.ConsumerConfig{
		Durable: "workers", AckPolicy: jetstream.AckExplicitPolicy, AckWait: 2 * time.Second, MaxAckPending: 64,
	})
	return err
}

func (c *client) Publish(ctx context.Context, m lab.Message) error {
	body, err := json.Marshal(m)
	if err != nil {
		return err
	}
	_, err = c.js.Publish(ctx, c.cfg.Name, body)
	return err
}

func (c *client) Consume(ctx context.Context, worker string, ready func(), handle lab.Handler) error {
	cons, err := c.js.Consumer(ctx, c.cfg.Name, "workers")
	if err != nil {
		return err
	}
	ready()
	for ctx.Err() == nil {
		batch, err := cons.Fetch(1, jetstream.FetchMaxWait(250*time.Millisecond))
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		for msg := range batch.Messages() {
			var m lab.Message
			if err := json.Unmarshal(msg.Data(), &m); err != nil {
				return err
			}
			meta, err := msg.Metadata()
			if err != nil {
				return err
			}
			d := lab.Delivery{Message: m, Position: fmt.Sprint(meta.Sequence.Stream), Redelivered: meta.NumDelivered > 1, ReceivedAt: time.Now()}
			if err := handle(ctx, d); err != nil {
				return err
			}
			err = msg.DoubleAck(ctx)
			c.cfg.Settled(d, err)
			if err != nil {
				return err
			}
		}
		if err := batch.Error(); err != nil && err != nats.ErrTimeout {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
	}
	return nil
}

func (c *client) Close() error { c.conn.Close(); return nil }
