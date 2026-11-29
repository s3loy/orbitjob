#!/usr/bin/env python3
"""Compare synchronous baselines and brokers with explicit completion timing."""

import argparse
import datetime
import hashlib
import json
from math import ceil
from pathlib import Path
import platform
import subprocess
import time

ROOT = Path(__file__).resolve().parent
ALL = ["direct", "http", "rabbitmq", "redis", "nats", "kafka"]


def bench_timeout_seconds(broker, count, publishers, consumers, work_ms):
    slots = min(publishers, consumers) if broker in ("direct", "http") else consumers
    simulated_work_seconds = ceil(ceil(count / slots) * work_ms / 1000)
    return 120 + simulated_work_seconds


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--brokers", nargs="+", choices=ALL, default=ALL)
    parser.add_argument("--messages", type=int, default=5000)
    parser.add_argument("--rounds", type=int, default=3)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if not 100 <= args.messages <= 100000 or not 1 <= args.rounds <= 10:
        parser.error("messages must be 100..100000; rounds must be 1..10")
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = (args.output or ROOT / "results" / f"comparison-{stamp}").resolve()
    out.mkdir(parents=True, exist_ok=False)

    def capture(command):
        return subprocess.check_output(command, cwd=ROOT, text=True).strip()

    binary = ROOT / "bin/mq-lab"
    subprocess.run(["go", "build", "-o", str(binary), "./cmd/mq-lab"], cwd=ROOT, check=True)
    docker = json.loads(capture(["docker", "info", "--format", "{{json .}} "]))
    sources = sorted(ROOT.rglob("*.go")) + [ROOT / n for n in ["go.mod", "go.sum", "compose.yaml", "Dockerfile.worker", "run-comparison.py"]]
    environment = {
        "started_utc": stamp, "platform": platform.platform(), "go": capture(["go", "version"]),
        "head": capture(["git", "rev-parse", "HEAD"]), "branch": capture(["git", "branch", "--show-current"]),
        "source_state": "uncommitted source; use hashes, not HEAD alone",
        "source_sha256": {str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest() for p in sources},
        "docker": {k: docker.get(k) for k in ["NCPU", "MemTotal", "ServerVersion", "Architecture"]},
        "baseline_usage": capture(["docker", "stats", "--no-stream", "--format", "{{.Name}} {{.CPUPerc}} {{.MemUsage}}"]),
        "messages": args.messages, "rounds": args.rounds, "payload_bytes": 1024,
        "workloads": {"0ms": [[1, 1], [8, 1], [8, 4]], "5ms_simulated_waiting": [[8, 4]]},
        "completion": "message construction until local successful completion/settlement observation; synchronous direct/HTTP return after processing, MQ publish returns after broker acknowledgment",
        "limits": "broker and HTTP worker: 2 CPU / 1536 MiB; host clients and direct baseline share the unrestricted host",
        "method": "finite closed-loop batches, 300-message warmup, three rounds, startup/shutdown excluded; no fixed-rate arrival schedule",
        "healthchecks": "readiness every 2s while starting, then every 5m to keep diagnostic subprocesses out of short timed runs",
    }
    (out / "environment.json").write_text(json.dumps(environment, indent=2) + "\n")
    (out / "measured-compose.yaml").write_text((ROOT / "compose.yaml").read_text())

    def compose(*command):
        with (out / "compose.log").open("a") as log:
            subprocess.run(["docker", "compose", *command], cwd=ROOT, stdout=log, stderr=log, check=True, timeout=180)

    def record(value):
        with (out / "runs.jsonl").open("a") as f:
            f.write(json.dumps(value, sort_keys=True) + "\n")

    def invoke(broker, tag, count, publishers, consumers, work):
        name = f"mq{time.time_ns()}"
        deadline = bench_timeout_seconds(broker, count, publishers, consumers, work)
        command = [
            str(binary), "bench", "--broker", broker, "--name", name, "--count", str(count),
            "--publishers", str(publishers), "--consumers", str(consumers), "--work-ms", str(work),
            "--quiet", "--timeout", f"{deadline}s",
        ]
        with (out / f"{broker}-{tag}.stderr.log").open("w") as log:
            run = subprocess.run(
                command, cwd=ROOT, stdout=subprocess.PIPE, stderr=log, text=True, timeout=deadline + 20
            )
        if run.returncode:
            (out / f"{broker}-{tag}.stdout.log").write_text(run.stdout)
            raise RuntimeError(f"{broker}/{tag} failed; inspect {out}")
        result = json.loads(run.stdout)
        result["scenario"] = tag
        record(result)
        if not result["success"] or result["missing"] or result["unexpected_or_corrupt"]:
            raise RuntimeError(f"invalid result for {broker}/{tag}")
        return result

    profiles = ["--profile", "http", "--profile", "rabbitmq", "--profile", "redis", "--profile", "nats", "--profile", "kafka"]
    if "http" in args.brokers:
        arch = {"aarch64": "arm64", "x86_64": "amd64"}.get(docker["Architecture"], docker["Architecture"])
        import os
        build_env = dict(os.environ, CGO_ENABLED="0", GOOS="linux", GOARCH=arch)
        subprocess.run(["go", "build", "-o", "bin/mq-worker-linux", "./cmd/mq-worker"], cwd=ROOT, env=build_env, check=True)
        compose("--profile", "http", "build", "http")

    for broker in args.brokers:
        compose(*profiles, "stop")
        print(f"{broker}: starting", flush=True)
        try:
            if broker != "direct":
                compose("--profile", broker, "up", "-d", "--wait", broker)
                record({"scenario": "image", "broker": broker, "image_id": capture(["docker", "inspect", "--format", "{{.Image}}", f"orbitjob-mq-lab-{broker}-1"])})
            invoke(broker, "warmup", 300, 8, 4, 0)
            for round_no in range(1, args.rounds + 1):
                cases = [(1, 1, 0), (8, 1, 0), (8, 4, 0), (8, 4, 5)]
                if round_no % 2 == 0:
                    cases.reverse()
                for publishers, consumers, work in cases:
                    tag = f"bench-p{publishers}-c{consumers}-w{work}-r{round_no}"
                    r = invoke(broker, tag, args.messages, publishers, consumers, work)
                    print(f"{broker} {tag}: {r['unique_settled_per_second']:.0f}/s; completion P99 {r['end_to_end_complete_ms']['p99']:.3f} ms", flush=True)
        finally:
            if broker != "direct":
                compose("--profile", broker, "stop", broker)
    print(f"Evidence: {out}", flush=True)


if __name__ == "__main__":
    main()
