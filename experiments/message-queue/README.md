# Message queue lab

Run the same simulated task through RabbitMQ, Redis Streams, NATS JetStream,
and Kafka. Observe offline backlog, competing consumers, acknowledgment,
consumer failure recovery, and a bounded performance workload. The lab is a
separate Go module and does not submit work to the OrbitJob runtime.
Two synchronous baselines compare the same simulated work with an in-process
function call and a direct HTTP request to a containerized worker.

## Build and start a broker

Requirements: Go 1.27.3 or later as declared in [go.mod](go.mod), Docker with Compose v2 and
support for `up --wait` and health-check `start_interval`, and Python 3 for
the automated runner.

From the OrbitJob repository root:

```bash
cd experiments/message-queue
go build -o bin/mq-lab ./cmd/mq-lab
```

Select one broker at a time. These commands operate on the
`orbitjob-mq-lab` Compose project and retain its named volumes.

| Broker | Start and wait for readiness | Stop |
|---|---|---|
| RabbitMQ | `docker compose --profile rabbitmq up -d --wait rabbitmq` | `docker compose --profile rabbitmq stop rabbitmq` |
| Redis Streams | `docker compose --profile redis up -d --wait redis` | `docker compose --profile redis stop redis` |
| NATS JetStream | `docker compose --profile nats up -d --wait nats` | `docker compose --profile nats stop nats` |
| Kafka | `docker compose --profile kafka up -d --wait kafka` | `docker compose --profile kafka stop kafka` |

Each broker container is limited to 2 CPUs and 1536 MiB of memory. The Go
clients run on the host. Kafka also runs a short initialization container to
set ownership of its data volume. The Compose services bind their published ports to
`127.0.0.1`.

## Send and consume tasks

Use the same `--broker`, `--name`, `--count`, and `--bytes` for the producer
and consumer. Select a new name for each independent experiment: a repeated
name reuses the existing queue, stream, topic, and consumer progress.

The following example publishes ten tasks while consumers are offline.
Each task simulates 500 ms of work.

```bash
broker=rabbitmq
name=mqplay1

./bin/mq-lab init --broker "$broker" --name "$name"
./bin/mq-lab publish --broker "$broker" --name "$name" --count 10 --bytes 1024 --work-ms 500
```

Inspect the backlog using the observation commands below. Then start two
competing consumers:

```bash
./bin/mq-lab consume --broker "$broker" --name "$name" --count 10 --bytes 1024 --consumers 2
```

Change `broker` to `redis`, `nats`, or `kafka` after starting the corresponding
Compose service. Message IDs are `<name>-000000` through `<name>-000009` in
this example. Delivery logs go to stderr; the final JSON result goes to
stdout. The consumer validates every expected ID and the payload before
acknowledging. A successful `publish` result confirms publication through the
configured client API; it does not mean a consumer has completed the task.

The default `--count` is 10 and `--bytes` is 1024. Names must match
`[a-z][a-z0-9_]{0,60}`. The `--bytes` value describes the payload only; the
encoded JSON envelope adds bytes. `--work-ms` is carried in the published
message, so set it on `publish`, `demo`, or `bench`, rather than expecting a
consumer flag to replace previously published task durations.

### Observe acknowledgment failure and recovery

The demonstration command publishes with consumers offline, receives one
message without acknowledging it, closes that consumer session, and starts
two replacement consumers. Use a fresh name:

```bash
./bin/mq-lab demo --broker rabbitmq --name mqdemo1 --count 10 --bytes 1024 --work-ms 100
```

The default simulated duration is zero; `--work-ms 100` makes the delivery
sequence easier to follow. The result includes the repeated delivery and
requires all ten unique IDs to settle successfully.

For a separate-process demonstration, publish a fresh batch, fail the first
consumer before acknowledgment, and then start replacement consumers:

```bash
./bin/mq-lab publish --broker rabbitmq --name mqfail1 --count 10 --bytes 1024 --work-ms 500
./bin/mq-lab consume --broker rabbitmq --name mqfail1 --count 10 --bytes 1024 --fail-first
# The previous command is expected to exit unsuccessfully.
./bin/mq-lab consume --broker rabbitmq --name mqfail1 --count 10 --bytes 1024 --consumers 2
```

Compare the failed message ID with the replacement consumer's log. Each
process has its own duplicate counter, so a zero counter in the replacement
process does not disprove a duplicate across processes. Kafka has no native
per-record redelivery flag; use the message ID to establish replay.

This lab limits simulated work to 1000 ms. Redis reclamation and JetStream
acknowledgment use short 2-second intervals for the experiment. Real tasks
that exceed those intervals require a suitable acknowledgment deadline,
renewal strategy, or pending-entry recovery policy.

## Inspect the brokers

| Broker | Host endpoint | Observation |
|---|---|---|
| RabbitMQ | AMQP `127.0.0.1:25672` | [Management UI](http://127.0.0.1:25673/), user `lab`, password `local-lab-only` |
| Redis Streams | `127.0.0.1:26379` | Stream length, group progress, and pending entries using `redis-cli` |
| NATS JetStream | `127.0.0.1:24222` | [JetStream monitoring JSON](http://127.0.0.1:28222/jsz?streams=true&consumers=true) |
| Kafka | `127.0.0.1:29092` | Topic partitions and group offsets using the bundled Kafka scripts |

In RabbitMQ Management, open **Queues and Streams**, then the queue named by
`--name`. **Ready** counts messages waiting for delivery; **Unacked** counts
deliveries awaiting acknowledgment. With 500 ms tasks, the latter can be
visible while a consumer is processing. The UI also supports manual
publication and message retrieval for development; retrieving a message can
change the queue state used by an experiment.

For Redis, replace `mqplay1` with the experiment's name:

```bash
docker compose --profile redis exec redis redis-cli XLEN mqplay1
docker compose --profile redis exec redis redis-cli XINFO GROUPS mqplay1
docker compose --profile redis exec redis redis-cli XPENDING mqplay1 workers
```

`XACK` removes an entry from the consumer group's pending list, not from the
stream. Consequently, `XLEN` can remain 10 after all tasks complete.

The NATS endpoint above exposes monitoring data; it is not a complete
browser-based management console. This lab does not add a third-party GUI.

For Kafka, the scripts inside the container use the internal listener:

```bash
docker compose --profile kafka exec kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server kafka:9094 --describe --topic mqplay1
docker compose --profile kafka exec kafka /opt/kafka/bin/kafka-consumer-groups.sh --bootstrap-server kafka:9094 --describe --group mqplay1-workers
```

Kafka offset commits advance consumer progress; they do not delete the
records. The topic's `retention.ms` is one hour; physical deletion also depends
on broker cleanup and segment rolling. Ordering applies within each partition, not across all four
partitions.

## Run the performance workload

For one broker, a finite batch with eight concurrent publishers and four
consumers is:

```bash
./bin/mq-lab bench --broker rabbitmq --name mqbench1 --count 5000 --bytes 1024 --publishers 8 --consumers 4 --quiet
```

Use `--work-ms 0` to measure the messaging path without simulated work.
Broker publisher operations wait for the configured publication
acknowledgment; consumers process and acknowledge or commit each
delivery individually. The measured interval starts after consumers report
readiness and ends after publication completes and all expected unique IDs
have settled. Setup and consumer shutdown are excluded.

Run the complete sequential experiment with:

```bash
python3 run-experiment.py --messages 5000 --rounds 3
```

The runner builds the executable, stops only this lab's Compose services,
and runs one broker at a time. For each broker it performs:

1. An offline-backlog and failed-session recovery demonstration.
2. Publication, a clean broker stop/start with the volume retained, and
   consumption of every expected message.
3. An actual consumer-process kill after receipt and before acknowledgment,
   followed by recovery of the same message ID in a replacement process.
4. A 300-message warmup, then three rounds of 5000 messages for each profile:

   | Profile | Publishers | Consumers | Payload |
   |---|---:|---:|---:|
   | p1c1 | 1 | 1 | 1024 bytes plus JSON |
   | p8c1 | 8 | 1 | 1024 bytes plus JSON |
   | p8c4 | 8 | 4 | 1024 bytes plus JSON |

The runner alternates profile order between rounds and stops the tested
broker after each broker's experiment. Existing OrbitJob containers remain
running and can compete for host resources.

Results are written to `results/<UTC timestamp>/`. Use `--output /absolute/path`
to choose a new, nonexisting destination. `environment.json` records host and
Docker details, baseline container usage, the Git revision and branch, and
SHA-256 hashes of the lab source and configuration. The hashes identify the
uncommitted experiment source more precisely than the Git revision alone.
`runs.jsonl` retains the individual JSON results and image IDs. Additional
files retain stderr, Compose output, and failed-command stdout. Resource
snapshots are collected after workloads; they are not peak resource profiles.

Interpret these fields together:

| Field | Meaning |
|---|---|
| `unique_settled_per_second` | Unique IDs successfully acknowledged or committed per measured batch second |
| `publish_confirm_ms` | Publication-call latency; broker acknowledgment for MQ, completed work for synchronous baselines |
| `end_to_end_receive_ms` | Time from message construction to the local handler; for HTTP this is after receipt of the completed RPC response |
| `end_to_end_complete_ms` | Time from the task's actual submission start (`sent_ns`) to successful local completion, acknowledgment, or commit observation |
| `batch_ready_to_complete_ms` | Time from the batch's common ready timestamp (`ready_ns`) to completion, including tasks that synchronous publishers have not yet submitted |
| `receive_to_settle_call_ms` | Time from the decoded delivery to completion of its acknowledgment or commit call |
| `missing` | Expected IDs without a successful settlement |
| `duplicate_deliveries` | Repeated IDs observed within the command's process |
| `unexpected_or_corrupt` | Invalid IDs or payloads |
| `publish_errors_or_unknown` | Failed publication calls, including ambiguous outcomes |
| `settle_call_errors` | Failed acknowledgment or commit calls |

Latency fields contain p50, p95, and p99 in milliseconds. Benchmark timestamps
come from the same process, avoiding cross-host clock differences. A failed
or incomplete run must remain visible in the evidence. These measurements
describe a finite batch through these adapters; they do not establish
sustained saturation throughput or a general performance ranking.

## Compare synchronous calls with queues

The `direct` and `http` baselines support `bench` only. They provide no
offline backlog, persistent task storage, or automatic redelivery. The same
`--consumers` setting limits concurrent work to one or four worker slots.
When all slots are busy, the synchronous publisher waits for a slot and then
waits for work to finish.

`direct` invokes the handler in the publisher's process. It performs no JSON
encoding or network request. Run it without starting a Compose service:

```bash
./bin/mq-lab bench --broker direct --name mqdirect1 --count 5000 --bytes 1024 --publishers 8 --consumers 4 --work-ms 5 --quiet
```

`http` sends a JSON task to a separate worker in Docker. The worker waits for
the task's `work_ms`, then echoes the completed task. The client verifies the
entire response before declaring completion. Connection reuse is enabled,
with at most four connections per host. Redirects and automatic work-request
replay are disabled. The request, response, and simulated wait honor
cancellation; a connection failure can still leave the caller uncertain
whether the server finished before its response was lost.

Build the static worker for the Docker engine's architecture. The command
below targets ARM64; use `GOARCH=amd64` for an x86-64 Docker engine:

```bash
CGO_ENABLED=0 GOOS=linux GOARCH=arm64 go build -o bin/mq-worker-linux ./cmd/mq-worker
docker compose --profile http build http
docker compose --profile http up -d --wait http
./bin/mq-lab bench --broker http --name mqhttp1 --count 5000 --bytes 1024 --publishers 8 --consumers 4 --work-ms 5 --quiet
docker compose --profile http stop http
```

The worker is available at `http://127.0.0.1:28080`; `GET /healthz` returns
204 and `POST /work` accepts the lab's task JSON. It rejects invalid IDs,
payloads over 64 KiB, request bodies over 128 KiB, and durations outside
0–1000 ms. The worker container has the same 2 CPU and 1536 MiB limit as each
broker. The in-process baseline and all Go clients use the shared host without
that container limit.

Run all six paths through the comparison runner:

```bash
python3 run-comparison.py --messages 5000 --rounds 3
```

This runner builds the worker for the Docker engine, runs one path at a time,
and retains evidence in `results/comparison-<UTC timestamp>/`. For each path,
it runs a 300-message warmup and three rounds of these finite batches:

| Simulated work | Publishers | Consumers | Purpose |
|---|---:|---:|---|
| 0 ms | 1 | 1 | Single publisher and worker |
| 0 ms | 8 | 1 | Concurrent publishers, one worker |
| 0 ms | 8 | 4 | Concurrent publishers and workers |
| 5 ms | 8 | 4 | The same short simulated task across all six paths |

The defaults produce 72 measured batches of 5000 tasks, plus one 300-task
warmup for each of the six paths. Existing evidence from the four-broker
experiment is retained separately.

Each batch adds its estimated simulated wait to the two-minute command
deadline. The runner waits a further 20 seconds for the process to report its
result and exit. For example, 100000 tasks at 5 ms across four workers require
at least 125 seconds of simulated wait, so the command deadline is 245 seconds.

The exploratory comparison recorded on 2026-11-03 is retained in
`results/with-baselines-2026-11-03` and is superseded by the later comparison from that date.
RabbitMQ's previous 3-second health-check schedule repeatedly ran
`check_running` and `check_port_connectivity` inside its 2-CPU container;
individual diagnostic invocations were observed to take 1.8–4.3 seconds and
could interfere with measurement. The current Compose health checks use
`start_period: 90s`, `start_interval: 2s`, and `interval: 5m` to retain fast
startup checks while reducing diagnostic subprocess activity during short
measurement batches. This does not isolate all background activity or
establish that health checks caused every performance difference; shared host
load remains a limitation. The later run recorded evidence in
`results/with-baselines-final-2026-11-03`. These directory names are selected
with `--output`; the runner does not hard-code dates or change its default
three rounds of 5000 tasks and 300-task warmup.

The 5 ms task is a timer-based wait, representing waiting rather than CPU
computation. HTTP performs that wait on the worker; the client does not repeat
it. `publish_confirm_ms` for synchronous calls includes completed work, while
the MQ value ends at publication acknowledgment before consumer completion.
Use `end_to_end_complete_ms` to inspect the interval after a task actually
starts submission, and keep the publication metric when comparing how soon a
caller can resume.

The legacy HTTP `end_to_end_receive_ms` is measured after the completed HTTP
response reaches the client. It is not the HTTP server's handler-entry time
and must not be treated as the same stage as MQ consumer receipt.

These are finite, closed-loop batches without a fixed external arrival rate.
Synchronous calls apply backpressure to publishers during work; MQ publishers
can place the batch into broker backlog first. A task's `sent_ns` is assigned
when a publisher can start submitting it, so the submission-to-completion
metric excludes waiting before submission. A low synchronous P99 on that
metric does not establish that the same batch of tasks finished sooner.

Every benchmark task also carries the common batch start as `ready_ns`.
`batch_ready_to_complete_ms` includes both waiting before submission and
waiting inside the tested path. Use it together with whole-batch throughput
to compare completion of the same initially ready batch. Resource limits,
completion guarantees, and the host-versus-container topology still differ.
The comparison runner measures performance; offline-backlog, restart, and
consumer-kill scenarios remain in `run-experiment.py` for the four brokers.

## Acknowledgment and persistence settings

The common resource limits do not make the brokers' durability or retention
semantics equivalent.

| Broker | Publication and storage | Consumer completion and recovery |
|---|---|---|
| RabbitMQ | Classic durable queue, persistent messages, publisher confirms, mandatory routing | Manual acknowledgment, prefetch 1; an unacknowledged delivery is requeued when its session closes. `basic.ack` has no separate broker response, so settlement records completion of the local send call. |
| Redis Streams | `XADD`, AOF enabled with `appendfsync everysec` | `XREADGROUP` and `XACK`; `XAUTOCLAIM` checks pending entries with at least 2 seconds idle time, scanning about once per second. Successful acknowledgment does not delete a stream entry. |
| NATS JetStream | File storage, one replica, WorkQueue retention, acknowledged JetStream publication; the pinned 2.11.9 server's default file synchronization interval is 2 minutes | Durable `workers` pull consumer, explicit acknowledgment, 2-second AckWait, and `DoubleAck`. Expired unacknowledged deliveries become eligible for redelivery. |
| Kafka | Four partitions, replication factor 1, `acks=all`, compression disabled, round-robin partitioning | Consumer group with automatic commits disabled; process one record, synchronously commit its offset, then allow rebalance. Failure leaves that record uncommitted. |

An acknowledgment is not a universal per-message `fsync` boundary. Redis's
every-second AOF synchronization and JetStream's
[2-minute default background synchronization](https://github.com/nats-io/nats-server/blob/v2.11.9/server/filestore.go#L318)
have different failure windows; a JetStream PubAck is not a power-loss guarantee
for each message. Kafka's `acks=all` covers the
configured in-sync replica set; this lab has only one replica. RabbitMQ's
publisher confirm and consumer acknowledgment are separate mechanisms.
The classic queue used here does not require `fsync` before its publisher
confirm; [quorum queues provide a different persistence boundary](https://www.rabbitmq.com/blog/2025/01/17/how-are-the-messages-stored).

Kafka's per-record synchronous commit is deliberately conservative for this
teaching workload and can dominate its result. Batched commits and optimized
producer settings can produce different throughput and latency. Redis and
Kafka retain consumed records, whereas the RabbitMQ and JetStream work-queue
configurations remove acknowledged work, so retained data sizes also differ.

The restart experiment covers a clean stop/start. The process-kill experiment
covers a failed consumer. Neither establishes power-loss durability,
multi-node failover, production capacity, or exactly-once application effects.

## Stop the lab

Stop all services belonging to this experiment while retaining data:

```bash
docker compose --profile http --profile rabbitmq --profile redis --profile nats --profile kafka stop
```

Use a fresh `--name` when resuming experiments after a stop. Existing names
continue from their stored consumer state. The commands above do not remove
named volumes or operate on OrbitJob's other Compose or kind environments.

## Protocol references

- [RabbitMQ acknowledgments and publisher confirms](https://www.rabbitmq.com/docs/confirms)
- [Redis Streams and consumer groups](https://redis.io/docs/latest/develop/data-types/streams/)
- [Redis persistence and AOF synchronization](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)
- [NATS JetStream](https://docs.nats.io/concepts/jetstream)
- [Apache Kafka design and delivery semantics](https://kafka.apache.org/44/design/design/)
