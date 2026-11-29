#!/usr/bin/env python3
"""Run bounded, sequential local messaging experiments; retain raw evidence."""

import argparse
import datetime
import hashlib
import json
from pathlib import Path
import platform
import re
import subprocess
import time

ROOT = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--brokers", nargs="+", choices=["rabbitmq", "redis", "nats", "kafka"], default=["rabbitmq", "redis", "nats", "kafka"])
    parser.add_argument("--messages", type=int, default=5000)
    parser.add_argument("--rounds", type=int, default=3)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if not 100 <= args.messages <= 100000 or not 1 <= args.rounds <= 10:
        parser.error("messages must be 100..100000 and rounds 1..10")
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    out = (args.output or ROOT / "results" / stamp).resolve()
    out.mkdir(parents=True, exist_ok=False)
    binary = ROOT / "bin" / "mq-lab"
    subprocess.run(["go", "build", "-o", str(binary), "./cmd/mq-lab"], cwd=ROOT, check=True)

    def capture(command):
        return subprocess.check_output(command, cwd=ROOT, text=True).strip()

    environment = {
        "started_utc": stamp, "platform": platform.platform(), "machine": platform.machine(),
        "go": capture(["go", "version"]),
        "git_head": capture(["git", "rev-parse", "HEAD"]),
        "git_branch": capture(["git", "branch", "--show-current"]),
        "source_state": "uncommitted lab source; HEAD alone does not identify the experiment",
        "docker": json.loads(capture(["docker", "info", "--format", "{{json .}}"])),
        "existing_containers": capture(["docker", "ps", "--format", "{{.Names}} {{.Image}}"]),
        "baseline_usage": capture(["docker", "stats", "--no-stream", "--format", "{{.Name}} {{.CPUPerc}} {{.MemUsage}}"]),
        "messages": args.messages, "rounds": args.rounds,
        "profiles": [[1, 1], [8, 1], [8, 4]], "payload_bytes": 1024,
        "measurement": "finite batch, startup and shutdown excluded; not sustained saturation throughput",
    }
    environment["source_sha256"] = {
        str(path.relative_to(ROOT)): hashlib.sha256(path.read_bytes()).hexdigest()
        for path in sorted(ROOT.rglob("*.go"))
    }
    for filename in ["go.mod", "go.sum", "compose.yaml", "run-experiment.py"]:
        environment["source_sha256"][filename] = hashlib.sha256((ROOT / filename).read_bytes()).hexdigest()
    # Keep only operational fields rather than the host's complete Docker config.
    environment["docker"] = {k: environment["docker"].get(k) for k in ["NCPU", "MemTotal", "ServerVersion", "Architecture", "OSType", "OperatingSystem"]}
    (out / "environment.json").write_text(json.dumps(environment, indent=2) + "\n")
    evidence = out / "runs.jsonl"

    def record(value):
        with evidence.open("a") as f:
            f.write(json.dumps(value, sort_keys=True) + "\n")

    def compose(*command):
        with (out / "compose.log").open("a") as log:
            subprocess.run(["docker", "compose", *command], cwd=ROOT, stdout=log, stderr=log, check=True, timeout=180)

    def invoke(broker, command, name, *flags, tag):
        path = out / f"{broker}-{tag}.stderr.log"
        with path.open("w") as log:
            run = subprocess.run([str(binary), command, "--broker", broker, "--name", name, *map(str, flags)], cwd=ROOT, stdout=subprocess.PIPE, stderr=log, text=True, timeout=150)
        if run.returncode:
            (out / f"{broker}-{tag}.stdout.log").write_text(run.stdout)
            raise RuntimeError(f"{broker}/{tag} failed ({run.returncode}); see {path}")
        result = json.loads(run.stdout)
        if not result["success"]:
            raise RuntimeError(f"{broker}/{tag}: unsuccessful verification")
        result.update(scenario=tag, command=command)
        record(result)
        return result

    for broker in args.brokers:
        # Stop only this experiment's services. Existing OrbitJob clusters stay running.
        compose("--profile", "rabbitmq", "--profile", "redis", "--profile", "nats", "--profile", "kafka", "stop")
        print(f"{broker}: starting", flush=True)
        compose("--profile", broker, "up", "-d", "--wait", broker)
        image = capture(["docker", "inspect", "--format", "{{.Image}}", f"orbitjob-mq-lab-{broker}-1"])
        record({"scenario": "image", "broker": broker, "image_id": image})
        prefix = f"mq{time.time_ns()}"
        try:
            demo = invoke(broker, "demo", prefix + "d", "--count", 10, "--bytes", 128, "--work-ms", 100, tag="demo")
            if demo["duplicate_deliveries"] < 1:
                raise RuntimeError("failure demonstration did not redeliver the failed identity")

            # A clean broker stop/start verifies retained state, not power-loss durability.
            name = prefix + "r"
            invoke(broker, "publish", name, "--count", 10, "--bytes", 128, tag="restart-publish")
            compose("--profile", broker, "stop", broker)
            compose("--profile", broker, "up", "-d", "--wait", broker)
            invoke(broker, "consume", name, "--count", 10, "--bytes", 128, "--consumers", 2, "--quiet", tag="clean-broker-restart")

            # Kill an actual consumer process after it logs receipt, before its 1s handler completes.
            name = prefix + "k"
            invoke(broker, "publish", name, "--count", 10, "--bytes", 128, "--work-ms", 1000, tag="kill-publish")
            killed_log = out / f"{broker}-killed-consumer.stderr.log"
            with killed_log.open("w") as log, (out / f"{broker}-killed-consumer.stdout.log").open("w") as stdout:
                proc = subprocess.Popen([str(binary), "consume", "--broker", broker, "--name", name, "--count", "10", "--bytes", "128"], cwd=ROOT, stdout=stdout, stderr=log)
                try:
                    deadline = time.monotonic() + 45
                    match = None
                    while time.monotonic() < deadline:
                        match = re.search(r"received id=(\S+)", killed_log.read_text())
                        if match:
                            break
                        if proc.poll() is not None:
                            raise RuntimeError("consumer exited before receiving a message")
                        time.sleep(.01)
                    if not match:
                        raise RuntimeError("consumer did not receive before deadline")
                finally:
                    if proc.poll() is None:
                        proc.kill()
                    proc.wait(timeout=10)
            resumed = invoke(broker, "consume", name, "--count", 10, "--bytes", 128, "--consumers", 2, tag="killed-consumer-recovery")
            failed_id = match.group(1)
            repeated = f"received id={failed_id} " in (out / f"{broker}-killed-consumer-recovery.stderr.log").read_text()
            record({"broker": broker, "scenario": "cross-process-redelivery", "failed_id": failed_id, "same_id_observed_again": repeated, "killed_exit_code": proc.returncode})
            if not repeated or resumed["missing"]:
                raise RuntimeError("killed consumer's identity was not recovered")

            invoke(broker, "bench", prefix + "w", "--count", 300, "--publishers", 8, "--consumers", 4, "--quiet", tag="warmup")
            for round_no in range(1, args.rounds + 1):
                # Alternate profiles to reduce a fixed profile-order bias.
                profiles = [(1, 1), (8, 1), (8, 4)]
                if round_no % 2 == 0:
                    profiles.reverse()
                for publishers, consumers in profiles:
                    tag = f"bench-p{publishers}-c{consumers}-r{round_no}"
                    result = invoke(broker, "bench", prefix + f"b{round_no}{publishers}{consumers}", "--count", args.messages, "--publishers", publishers, "--consumers", consumers, "--quiet", tag=tag)
                    print(f"{broker}: {tag}: {result['unique_settled_per_second']:.0f} unique/s, p99 receive {result['end_to_end_receive_ms']['p99']:.2f} ms", flush=True)
                    record({"scenario": "resource-snapshot", "broker": broker, "profile": tag, "stats": capture(["docker", "stats", "--no-stream", "--format", "{{.Name}} {{.CPUPerc}} {{.MemUsage}}", f"orbitjob-mq-lab-{broker}-1"])})
        finally:
            compose("--profile", broker, "stop", broker)
        print(f"{broker}: verified usage, clean restart, consumer kill, and benchmark matrix", flush=True)
    print(f"Evidence: {out}", flush=True)


if __name__ == "__main__":
    main()
