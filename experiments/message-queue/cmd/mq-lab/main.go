package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"regexp"
	"sync"
	"syscall"
	"time"

	"orbitjob-mq-lab/internal/httplab"
	"orbitjob-mq-lab/internal/kafkalab"
	"orbitjob-mq-lab/internal/lab"
	"orbitjob-mq-lab/internal/natslab"
	"orbitjob-mq-lab/internal/rabbitlab"
	"orbitjob-mq-lab/internal/redislab"
	"orbitjob-mq-lab/internal/synclab"
)

type options struct {
	command, broker, name, url                  string
	count, bytes, publishers, consumers, workMS int
	quiet, failFirst                            bool
	timeout                                     time.Duration
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}

func run() error {
	if len(os.Args) < 2 {
		return errors.New("usage: mq-lab init|publish|consume|demo|bench [--broker rabbitmq|redis|nats|kafka] [flags]")
	}
	o := options{command: os.Args[1]}
	switch o.command {
	case "init", "publish", "consume", "demo", "bench":
	default:
		return fmt.Errorf("unknown command %q", o.command)
	}
	f := flag.NewFlagSet(o.command, flag.ContinueOnError)
	f.StringVar(&o.broker, "broker", "rabbitmq", "rabbitmq, redis, nats, kafka, direct, or http")
	f.StringVar(&o.name, "name", "", "isolated resource name; publish/consume must use the same name")
	f.StringVar(&o.url, "url", "", "override the local Compose broker endpoint")
	f.IntVar(&o.count, "count", 10, "messages to publish, verify, or consume before stopping")
	f.IntVar(&o.bytes, "bytes", 1024, "payload bytes, excluding the JSON envelope")
	f.IntVar(&o.publishers, "publishers", 1, "concurrent acknowledged publishers (1..8)")
	f.IntVar(&o.consumers, "consumers", 1, "competing consumers (1..4)")
	f.IntVar(&o.workMS, "work-ms", 0, "simulated waiting per task (0..1000 ms; this is not CPU work)")
	f.BoolVar(&o.quiet, "quiet", false, "suppress per-delivery teaching logs")
	f.BoolVar(&o.failFirst, "fail-first", false, "stop the consumer before acknowledging its first delivery")
	f.DurationVar(&o.timeout, "timeout", 2*time.Minute, "whole-command deadline")
	if err := f.Parse(os.Args[2:]); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return nil
		}
		return err
	}
	if f.NArg() != 0 {
		return fmt.Errorf("unexpected arguments: %v", f.Args())
	}
	if o.name == "" {
		o.name = fmt.Sprintf("mq%d", time.Now().UnixNano())
	}
	if !regexp.MustCompile(`^[a-z][a-z0-9_]{0,60}$`).MatchString(o.name) {
		return errors.New("name must match [a-z][a-z0-9_]{0,60}")
	}
	if o.count < 1 || o.count > 100000 || o.bytes < 1 || o.bytes > 65536 || o.publishers < 1 || o.publishers > 8 || o.consumers < 1 || o.consumers > 4 || o.workMS < 0 || o.workMS > 1000 || o.timeout <= 0 || o.timeout > 10*time.Minute {
		return errors.New("invalid bounds: count 1..100000, bytes 1..65536, publishers 1..8, consumers 1..4, work-ms 0..1000, timeout (0,10m]")
	}
	if (o.broker == "direct" || o.broker == "http") && o.command != "bench" {
		return errors.New("synchronous direct/http baselines support bench only; they have no offline queue or recovery")
	}
	if o.failFirst && o.command != "consume" {
		return errors.New("--fail-first is only valid with consume")
	}
	root, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	ctx, cancel := context.WithTimeout(root, o.timeout)
	defer cancel()
	tr := lab.NewTracker(o.name, o.count, o.bytes)
	cfg := lab.Config{Context: ctx, URL: o.url, Name: o.name, OnSettled: tr.Settled}
	c, err := open(o.broker, cfg)
	if err != nil {
		return err
	}
	defer c.Close()
	if err := c.Setup(ctx); err != nil {
		return err
	}
	switch o.command {
	case "init":
		return json.NewEncoder(os.Stdout).Encode(map[string]any{"broker": o.broker, "name": o.name, "ready": true})
	case "publish":
		err = publish(ctx, c, tr, o)
		r := tr.Result()
		r.Broker = o.broker
		r.Name = o.name
		r.Success = err == nil
		if err != nil {
			r.Error = err.Error()
		}
		_ = json.NewEncoder(os.Stdout).Encode(r)
		return err
	case "consume":
		return consumeOnly(ctx, c, tr, o)
	case "demo":
		return demo(ctx, c, tr, o)
	case "bench":
		return benchmark(ctx, c, tr, o)
	default:
		return fmt.Errorf("unknown command %q", o.command)
	}
}

func open(broker string, cfg lab.Config) (lab.Client, error) {
	defaults := map[string]string{"rabbitmq": "amqp://lab:local-lab-only@127.0.0.1:25672/", "redis": "redis://127.0.0.1:26379/0", "nats": "nats://127.0.0.1:24222", "kafka": "127.0.0.1:29092", "direct": "", "http": "http://127.0.0.1:28080"}
	url, ok := defaults[broker]
	if !ok {
		return nil, fmt.Errorf("unknown broker %q", broker)
	}
	if cfg.URL == "" {
		cfg.URL = url
	}
	switch broker {
	case "rabbitmq":
		return rabbitlab.New(cfg)
	case "redis":
		return redislab.New(cfg)
	case "nats":
		return natslab.New(cfg)
	case "direct":
		return synclab.New(cfg, nil, false)
	case "http":
		return httplab.New(cfg)
	default:
		return kafkalab.New(cfg)
	}
}

func publish(ctx context.Context, c lab.Client, tr *lab.Tracker, o options) error {
	jobs := make(chan int)
	errs := make(chan error, o.publishers)
	var wg sync.WaitGroup
	for range o.publishers {
		wg.Go(func() {
			for i := range jobs {
				start := time.Now()
				err := c.Publish(ctx, tr.Message(i, o.workMS))
				tr.Published(start, err)
				if err != nil {
					errs <- err
					return
				}
			}
		})
	}
	go func() {
		defer close(jobs)
		for i := 0; i < o.count; i++ {
			select {
			case jobs <- i:
			case <-ctx.Done():
				return
			case err := <-errs:
				errs <- err
				return
			}
		}
	}()
	wg.Wait()
	select {
	case err := <-errs:
		return err
	default:
		return ctx.Err()
	}
}

func startConsumers(ctx context.Context, c lab.Client, tr *lab.Tracker, o options) (<-chan struct{}, <-chan error, func()) {
	ready := make(chan struct{}, o.consumers)
	errs := make(chan error, o.consumers)
	var wg sync.WaitGroup
	for i := 0; i < o.consumers; i++ {
		worker := fmt.Sprintf("worker%d", i+1)
		wg.Go(func() {
			err := c.Consume(ctx, worker, func() { ready <- struct{}{} }, func(ctx context.Context, d lab.Delivery) error {
				if err := tr.Receive(worker, d); err != nil {
					return err
				}
				if !o.quiet {
					fmt.Fprintf(os.Stderr, "%s received id=%s position=%s redelivered=%t\n", worker, d.Message.ID, d.Position, d.Redelivered)
				}
				if o.failFirst {
					return lab.ErrUnacked
				}
				if d.Message.WorkMS > 0 && !d.WorkHandled {
					timer := time.NewTimer(time.Duration(d.Message.WorkMS) * time.Millisecond)
					defer timer.Stop()
					select {
					case <-timer.C:
					case <-ctx.Done():
						return ctx.Err()
					}
				}
				return nil
			})
			if err != nil && ctx.Err() == nil {
				errs <- err
			}
		})
	}
	return ready, errs, wg.Wait
}

func awaitReady(ctx context.Context, ready <-chan struct{}, errs <-chan error, n int) error {
	for range n {
		select {
		case <-ready:
		case err := <-errs:
			return err
		case <-ctx.Done():
			return ctx.Err()
		}
	}
	return nil
}

func awaitDone(ctx context.Context, tr *lab.Tracker, errs <-chan error) error {
	select {
	case <-tr.Done():
		return nil
	case err := <-errs:
		return err
	case <-ctx.Done():
		return ctx.Err()
	}
}

func finish(tr *lab.Tracker, o options, start time.Time, err error) error {
	r := tr.Result()
	describeResult(&r, o)
	r.Broker = o.broker
	r.Name = o.name
	r.Publishers = o.publishers
	r.Consumers = o.consumers
	r.ElapsedSeconds = time.Since(start).Seconds()
	r.UniquePerSecond = float64(r.Settled) / r.ElapsedSeconds
	r.Success = err == nil && r.Missing == 0 && r.Unexpected == 0 && r.PublishErrors == 0 && r.SettleErrors == 0
	if err != nil {
		r.Error = err.Error()
	}
	if !r.Success && err == nil {
		err = errors.New("identity or acknowledgment verification failed")
		r.Error = err.Error()
	}
	if encodeErr := json.NewEncoder(os.Stdout).Encode(r); encodeErr != nil {
		return encodeErr
	}
	return err
}

func benchmark(ctx context.Context, c lab.Client, tr *lab.Tracker, o options) error {
	ctx, cancel := context.WithCancel(ctx)
	ready, errs, join := startConsumers(ctx, c, tr, o)
	defer func() { cancel(); join() }()
	if err := awaitReady(ctx, ready, errs, o.consumers); err != nil {
		return finish(tr, o, time.Now(), err)
	}
	start := time.Now()
	tr.SetBatchReady(start)
	if err := publish(ctx, c, tr, o); err != nil {
		cancel()
		join()
		return finish(tr, o, start, err)
	}
	err := awaitDone(ctx, tr, errs)
	// Exclude consumer shutdown from the measurement, but finish all callbacks
	// before reading the result to avoid a partial last acknowledgment.
	end := time.Now()
	cancel()
	join()
	r := tr.Result()
	describeResult(&r, o)
	r.Broker = o.broker
	r.Name = o.name
	r.Publishers = o.publishers
	r.Consumers = o.consumers
	r.ElapsedSeconds = end.Sub(start).Seconds()
	r.UniquePerSecond = float64(r.Settled) / r.ElapsedSeconds
	r.Success = err == nil && r.Published == o.count && r.Missing == 0 && r.Unexpected == 0 && r.PublishErrors == 0 && r.SettleErrors == 0
	if !r.Success && err == nil {
		err = errors.New("benchmark verification failed")
	}
	if err != nil {
		r.Error = err.Error()
	}
	if encodeErr := json.NewEncoder(os.Stdout).Encode(r); encodeErr != nil {
		return encodeErr
	}
	return err
}

func describeResult(r *lab.Result, o options) {
	r.WorkMS = o.workMS
	r.PublishBoundary = "broker publication acknowledgment; consumer completion is separate"
	r.ReceiveBoundary = "local consumer handler entry, before simulated work"
	if o.broker == "direct" || o.broker == "http" {
		r.PublishBoundary = "synchronous task completed; caller waited for a worker slot"
	}
	if o.broker == "http" {
		r.ReceiveBoundary = "HTTP response observed locally, after worker completed simulated work"
	}
}

func consumeOnly(ctx context.Context, c lab.Client, tr *lab.Tracker, o options) error {
	ctx, cancel := context.WithCancel(ctx)
	ready, errs, join := startConsumers(ctx, c, tr, o)
	start := time.Now()
	err := awaitReady(ctx, ready, errs, o.consumers)
	if err == nil {
		err = awaitDone(ctx, tr, errs)
	}
	cancel()
	join()
	return finish(tr, o, start, err)
}

func demo(ctx context.Context, c lab.Client, tr *lab.Tracker, o options) error {
	start := time.Now()
	fmt.Fprintln(os.Stderr, "1. Publish with consumers offline; broker accepts the backlog.")
	if err := publish(ctx, c, tr, o); err != nil {
		return finish(tr, o, start, err)
	}
	fmt.Fprintln(os.Stderr, "2. Receive one delivery and close its consumer session before acknowledgment.")
	var failed string
	err := c.Consume(ctx, "failedworker", func() {}, func(_ context.Context, d lab.Delivery) error {
		failed = d.Message.ID
		if err := tr.Receive("failedworker", d); err != nil {
			return err
		}
		fmt.Fprintf(os.Stderr, "Unacknowledged delivery: %s\n", failed)
		return lab.ErrUnacked
	})
	if !errors.Is(err, lab.ErrUnacked) {
		return finish(tr, o, start, fmt.Errorf("expected simulated failure, got %v", err))
	}
	fmt.Fprintln(os.Stderr, "3. Start two replacement consumers; verify every ID, including the failed delivery.")
	o.consumers = 2
	ctx, cancel := context.WithCancel(ctx)
	ready, errs, join := startConsumers(ctx, c, tr, o)
	err = awaitReady(ctx, ready, errs, 2)
	if err == nil {
		err = awaitDone(ctx, tr, errs)
	}
	cancel()
	join()
	return finish(tr, o, start, err)
}
