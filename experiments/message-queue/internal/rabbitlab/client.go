package rabbitlab

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"time"

	amqp "github.com/rabbitmq/amqp091-go"
	"orbitjob-mq-lab/internal/lab"
)

type publisher struct {
	ch       *amqp.Channel
	returned chan amqp.Return
}

type client struct {
	cfg       lab.Config
	conn      *amqp.Connection
	pubs      chan publisher
	raw       net.Conn
	stopWatch func() bool
}

func New(cfg lab.Config) (lab.Client, error) {
	ctx := cfg.Context
	if ctx == nil {
		ctx = context.Background()
	}
	var raw net.Conn
	var stopWatch func() bool
	conn, err := amqp.DialConfig(cfg.URL, amqp.Config{Heartbeat: 10 * time.Second, Dial: func(network, address string) (net.Conn, error) {
		socket, err := (&net.Dialer{Timeout: 5 * time.Second}).DialContext(ctx, network, address)
		if err != nil {
			return nil, err
		}
		raw = socket
		stopWatch = context.AfterFunc(ctx, func() { _ = socket.Close() })
		return socket, nil
	}})
	if err != nil {
		if stopWatch != nil {
			stopWatch()
		}
		if raw != nil {
			raw.Close()
		}
		return nil, err
	}
	c := &client{cfg: cfg, conn: conn, pubs: make(chan publisher, 8), raw: raw, stopWatch: stopWatch}
	for range cap(c.pubs) {
		ch, err := conn.Channel()
		if err != nil {
			c.Close()
			return nil, err
		}
		if err := ch.Confirm(false); err != nil {
			c.Close()
			return nil, err
		}
		c.pubs <- publisher{ch, ch.NotifyReturn(make(chan amqp.Return, 1))}
	}
	return c, nil
}

func (c *client) Setup(ctx context.Context) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	ch, err := c.conn.Channel()
	if err != nil {
		return err
	}
	defer ch.Close()
	_, err = ch.QueueDeclare(c.cfg.Name, true, false, false, false, amqp.Table{"x-queue-type": "classic"})
	return err
}

func (c *client) Publish(ctx context.Context, m lab.Message) error {
	var p publisher
	select {
	case p = <-c.pubs:
	case <-ctx.Done():
		return ctx.Err()
	}
	defer func() { c.pubs <- p }()
	body, err := json.Marshal(m)
	if err != nil {
		return err
	}
	dc, err := p.ch.PublishWithDeferredConfirm("", c.cfg.Name, true, false, amqp.Publishing{
		ContentType: "application/json", DeliveryMode: amqp.Persistent, MessageId: m.ID, Body: body,
	})
	if err != nil {
		return err
	}
	ok, err := dc.WaitContext(ctx)
	if err != nil {
		return fmt.Errorf("publish confirmation unknown: %w", err)
	}
	if !ok {
		return errors.New("broker rejected publish")
	}
	select {
	case ret := <-p.returned:
		return fmt.Errorf("unroutable publish: %s", ret.ReplyText)
	default:
		return nil
	}
}

func (c *client) Consume(ctx context.Context, worker string, ready func(), handle lab.Handler) error {
	ch, err := c.conn.Channel()
	if err != nil {
		return err
	}
	defer ch.Close()
	if err := ch.Qos(1, 0, false); err != nil {
		return err
	}
	msgs, err := ch.Consume(c.cfg.Name, worker, false, false, false, false, nil)
	if err != nil {
		return err
	}
	ready()
	for {
		select {
		case <-ctx.Done():
			return nil
		case msg, ok := <-msgs:
			if !ok {
				if ctx.Err() != nil {
					return nil
				}
				return errors.New("RabbitMQ delivery channel closed")
			}
			var m lab.Message
			if err := json.Unmarshal(msg.Body, &m); err != nil {
				return err
			}
			d := lab.Delivery{Message: m, Position: fmt.Sprint(msg.DeliveryTag), Redelivered: msg.Redelivered, ReceivedAt: time.Now()}
			if err := handle(ctx, d); err != nil {
				return err
			}
			err := msg.Ack(false)
			c.cfg.Settled(d, err)
			if err != nil {
				return err
			}
		}
	}
}

func (c *client) Close() error {
	c.stopWatch()
	_ = c.raw.SetDeadline(time.Now().Add(2 * time.Second))
	defer c.raw.Close()
	return c.conn.Close()
}
