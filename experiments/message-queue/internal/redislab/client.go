package redislab

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
	"orbitjob-mq-lab/internal/lab"
)

type client struct {
	cfg lab.Config
	db  *redis.Client
}

func New(cfg lab.Config) (lab.Client, error) {
	opts, err := redis.ParseURL(cfg.URL)
	if err != nil {
		return nil, err
	}
	opts.MaxRetries = -1
	opts.DialTimeout = 5 * time.Second
	opts.ContextTimeoutEnabled = true
	return &client{cfg, redis.NewClient(opts)}, nil
}

func (c *client) Setup(ctx context.Context) error {
	err := c.db.XGroupCreateMkStream(ctx, c.cfg.Name, "workers", "0").Err()
	if err != nil && strings.HasPrefix(err.Error(), "BUSYGROUP") {
		return nil
	}
	return err
}

func (c *client) Publish(ctx context.Context, m lab.Message) error {
	body, err := json.Marshal(m)
	if err != nil {
		return err
	}
	return c.db.XAdd(ctx, &redis.XAddArgs{Stream: c.cfg.Name, Values: map[string]any{"body": string(body)}}).Err()
}

func (c *client) Consume(ctx context.Context, worker string, ready func(), handle lab.Handler) error {
	ready()
	nextClaim := time.Time{}
	cursor := "0-0"
	for ctx.Err() == nil {
		if time.Now().After(nextClaim) {
			msgs, next, err := c.db.XAutoClaim(ctx, &redis.XAutoClaimArgs{
				Stream: c.cfg.Name, Group: "workers", Consumer: worker, MinIdle: 2 * time.Second, Start: cursor, Count: 1,
			}).Result()
			if err != nil && err != redis.Nil {
				if ctx.Err() != nil {
					return nil
				}
				return err
			}
			cursor = next
			if cursor == "0-0" {
				nextClaim = time.Now().Add(time.Second)
			}
			for _, m := range msgs {
				if err := c.process(ctx, m, true, handle); err != nil {
					return err
				}
			}
		}
		streams, err := c.db.XReadGroup(ctx, &redis.XReadGroupArgs{
			Group: "workers", Consumer: worker, Streams: []string{c.cfg.Name, ">"}, Count: 1, Block: 200 * time.Millisecond,
		}).Result()
		if err == redis.Nil {
			continue
		}
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			return err
		}
		for _, stream := range streams {
			for _, m := range stream.Messages {
				if err := c.process(ctx, m, false, handle); err != nil {
					return err
				}
			}
		}
	}
	return nil
}

func (c *client) process(ctx context.Context, msg redis.XMessage, redelivered bool, handle lab.Handler) error {
	body, ok := msg.Values["body"].(string)
	if !ok {
		return fmt.Errorf("stream message %s has no string body", msg.ID)
	}
	var m lab.Message
	if err := json.Unmarshal([]byte(body), &m); err != nil {
		return err
	}
	d := lab.Delivery{Message: m, Position: msg.ID, Redelivered: redelivered, ReceivedAt: time.Now()}
	if err := handle(ctx, d); err != nil {
		return err
	}
	n, err := c.db.XAck(ctx, c.cfg.Name, "workers", msg.ID).Result()
	if err == nil && n != 1 {
		err = fmt.Errorf("XACK removed %d entries, expected 1", n)
	}
	c.cfg.Settled(d, err)
	return err
}

func (c *client) Close() error { return c.db.Close() }
