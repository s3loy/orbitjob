// Package kafkalab demonstrates an acknowledged producer and a manual-commit
// consumer group. This deliberately commits each record for the teaching
// baseline; production Kafka throughput normally benefits from batch commits.
package kafkalab

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/twmb/franz-go/pkg/kadm"
	"github.com/twmb/franz-go/pkg/kerr"
	"github.com/twmb/franz-go/pkg/kgo"

	"orbitjob-mq-lab/internal/lab"
)

type client struct {
	cfg      lab.Config
	brokers  []string
	producer *kgo.Client
}

func New(cfg lab.Config) (lab.Client, error) {
	brokers := strings.Split(strings.TrimPrefix(cfg.URL, "kafka://"), ",")
	for i := range brokers {
		brokers[i] = strings.TrimSpace(brokers[i])
		if brokers[i] == "" {
			return nil, errors.New("Kafka broker address is empty")
		}
	}
	c := &client{cfg: cfg, brokers: brokers}
	opts := c.options("mq-lab-producer")
	opts = append(opts,
		kgo.RequiredAcks(kgo.AllISRAcks()),
		kgo.ProducerBatchCompression(kgo.NoCompression()),
		kgo.RecordPartitioner(kgo.RoundRobinPartitioner()),
		kgo.RecordDeliveryTimeout(10*time.Second),
		kgo.RecordRetries(3),
	)
	producer, err := kgo.NewClient(opts...)
	if err != nil {
		return nil, fmt.Errorf("create Kafka producer: %w", err)
	}
	c.producer = producer
	return c, nil
}

func (c *client) options(id string) []kgo.Opt {
	return []kgo.Opt{
		kgo.SeedBrokers(c.brokers...),
		kgo.ClientID(id),
		kgo.DialTimeout(3 * time.Second),
		kgo.RequestTimeoutOverhead(3 * time.Second),
		kgo.RequestRetries(3),
	}
}

func (c *client) Setup(ctx context.Context) error {
	admin := kadm.NewClient(c.producer)
	responses, err := admin.CreateTopics(ctx, 4, 1, map[string]*string{
		"cleanup.policy": kadm.StringPtr("delete"),
		"retention.ms":   kadm.StringPtr("3600000"),
	}, c.cfg.Name)
	if err != nil {
		return fmt.Errorf("create Kafka topic: %w", err)
	}
	response, ok := responses[c.cfg.Name]
	if !ok {
		return errors.New("Kafka create-topic response omitted the requested topic")
	}
	if response.Err != nil && !errors.Is(response.Err, kerr.TopicAlreadyExists) {
		return fmt.Errorf("create Kafka topic %s: %w", c.cfg.Name, response.Err)
	}
	topics, err := admin.ListTopics(ctx, c.cfg.Name)
	if err != nil {
		return fmt.Errorf("read Kafka topic metadata: %w", err)
	}
	topic, ok := topics[c.cfg.Name]
	if !ok {
		return errors.New("Kafka metadata omitted the requested topic")
	}
	if topic.Err != nil {
		return fmt.Errorf("read Kafka topic %s: %w", c.cfg.Name, topic.Err)
	}
	if len(topic.Partitions) != 4 {
		return fmt.Errorf("Kafka topic %s has %d partitions; this lab requires 4", c.cfg.Name, len(topic.Partitions))
	}
	for _, partition := range topic.Partitions {
		if partition.Err != nil {
			return fmt.Errorf("Kafka partition metadata: %w", partition.Err)
		}
		if len(partition.Replicas) != 1 {
			return fmt.Errorf("Kafka topic %s requires replication factor 1", c.cfg.Name)
		}
	}
	return nil
}

func (c *client) Publish(ctx context.Context, message lab.Message) error {
	body, err := json.Marshal(message)
	if err != nil {
		return err
	}
	return c.producer.ProduceSync(ctx, &kgo.Record{
		Topic: c.cfg.Name,
		Key:   []byte(message.ID),
		Value: body,
	}).FirstErr()
}

func (c *client) Consume(ctx context.Context, worker string, ready func(), handle lab.Handler) error {
	var readyOnce sync.Once
	opts := c.options("mq-lab-" + worker)
	opts = append(opts,
		kgo.ConsumerGroup(c.cfg.Name+"-workers"),
		kgo.ConsumeTopics(c.cfg.Name),
		kgo.ConsumeResetOffset(kgo.NewOffset().AtStart()),
		kgo.DisableAutoCommit(),
		kgo.BlockRebalanceOnPoll(),
		kgo.FetchMaxWait(100*time.Millisecond),
		kgo.OnPartitionsAssigned(func(_ context.Context, _ *kgo.Client, partitions map[string][]int32) {
			if len(partitions[c.cfg.Name]) != 0 {
				readyOnce.Do(ready)
			}
		}),
	)
	consumer, err := kgo.NewClient(opts...)
	if err != nil {
		return fmt.Errorf("create Kafka consumer: %w", err)
	}
	defer func() {
		// LeaveGroupContext bounds shutdown when the broker is unavailable.
		consumer.AllowRebalance()
		leaveCtx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = consumer.LeaveGroupContext(leaveCtx)
		consumer.CloseAllowingRebalance()
	}()

	for {
		fetches := consumer.PollRecords(ctx, 1)
		if ctx.Err() != nil {
			consumer.AllowRebalance()
			return ctx.Err()
		}
		if fetches.IsClientClosed() {
			return errors.New("Kafka consumer closed unexpectedly")
		}
		if fetchErrors := fetches.Errors(); len(fetchErrors) != 0 {
			consumer.AllowRebalance()
			return fmt.Errorf("fetch Kafka record: %w", fetchErrors[0].Err)
		}
		iter := fetches.RecordIter()
		if iter.Done() {
			consumer.AllowRebalance()
			continue
		}
		record := iter.Next()
		if err := c.process(ctx, consumer, record, handle); err != nil {
			consumer.AllowRebalance()
			return err
		}
		consumer.AllowRebalance()
	}
}

func (c *client) process(ctx context.Context, consumer *kgo.Client, record *kgo.Record, handle lab.Handler) error {
	var message lab.Message
	if err := json.Unmarshal(record.Value, &message); err != nil {
		return fmt.Errorf("decode Kafka record at %d:%d: %w", record.Partition, record.Offset, err)
	}
	delivery := lab.Delivery{
		Message:    message,
		Position:   fmt.Sprintf("%s/%d/%d", record.Topic, record.Partition, record.Offset),
		ReceivedAt: time.Now(),
		// Kafka does not expose a native per-record redelivery flag.
	}
	if err := handle(ctx, delivery); err != nil {
		return err
	}
	// A commit advances the partition's next offset. Polling and processing one
	// record at a time prevents committing over an unfinished earlier record.
	err := consumer.CommitRecords(ctx, record)
	c.cfg.Settled(delivery, err)
	if err != nil {
		return fmt.Errorf("commit Kafka offset: %w", err)
	}
	return nil
}

func (c *client) Close() error {
	c.producer.Close()
	return nil
}
