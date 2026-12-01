#!/usr/bin/env python3
"""Prepare, run and retire real Console fixtures in one guarded kind installation."""

import argparse
import base64
import contextlib
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

from registry_mirrors import PROFILE_ENV, image_registry, load_profile

ROOT = Path(__file__).resolve().parents[1]
CONTEXT = "kind-orbitjob-console-e2e"
NAMESPACE = "orbitjob"
LABEL = "orbitjob.io/installed-owner"
# Preserve fixture order, including M4 cases that share history.
SPEC_ORDER = ("console.spec.ts", "m4.spec.ts", "m4-retrospective.spec.ts",
              "m4-unknown.spec.ts", "monitoring.spec.ts", "manifest-export.spec.ts",
              "product.spec.ts", "roadmap.spec.ts", "roadmap-next.spec.ts",
              "documentation.spec.ts")
TEST_STATUSES = ("passed", "failed", "timedOut", "skipped", "interrupted")
ASSERTION_MATCHERS = (
    "toBe", "toBeDefined", "toBeDisabled", "toBeEnabled", "toBeGreaterThan",
    "toBeGreaterThanOrEqual", "toBeLessThan", "toBeLessThanOrEqual", "toBeNull",
    "toBeTruthy", "toBeUndefined", "toBeVisible", "toContain", "toContainText",
    "toEqual", "toHaveAttribute", "toHaveCount", "toHaveLength", "toHaveProperty",
    "toHaveText", "toHaveURL", "toHaveValue", "toMatch", "toMatchObject",
)


def private_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, prefix=path.name, delete=False) as stream:
        temporary = Path(stream.name)
        try:
            json.dump(value, stream, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
            os.replace(temporary, path)
        finally:
            temporary.unlink(missing_ok=True)


def read_private(path):
    info = path.lstat()
    if not path.is_file() or path.is_symlink() or info.st_mode & 0o077:
        raise RuntimeError("State must be a private regular file (0600)")
    return json.loads(path.read_text())


def run(args, env, text=None):
    result = subprocess.run(args, cwd=ROOT, env=env, input=text, text=True,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        # Commands may process private credentials; never echo their input or stderr.
        raise RuntimeError(f"{args[0]} {args[1]} failed (exit {result.returncode})")
    return result.stdout


def kube(env, *args, text=None):
    return run(["kubectl", "--context", CONTEXT, "-n", NAMESPACE, *args], env, text)


def guard(kubeconfig):
    path = Path(kubeconfig).expanduser().resolve()
    if not path.is_file() or path == Path.home() / ".kube/config":
        raise RuntimeError("Use a separate kubeconfig file, not ~/.kube/config")
    env = dict(os.environ, KUBECONFIG=str(path), ORBITJOB_CONSOLE_FIXTURE="1")
    if "orbitjob-console-e2e" not in run(["kind", "get", "clusters"], env).splitlines():
        raise RuntimeError("The dedicated local kind cluster is not present")
    config = json.loads(run(["kubectl", "config", "view", "--minify", "--flatten", "--raw", "-o", "json"], env))
    cluster = config["clusters"][0]["cluster"]
    user = config["users"][0]["user"]
    endpoint = urllib.parse.urlparse(cluster["server"])
    if config.get("current-context") != CONTEXT or endpoint.scheme != "https" or endpoint.hostname not in ("127.0.0.1", "localhost", "::1"):
        raise RuntimeError("Only the dedicated loopback kind-orbitjob-console-e2e is allowed")
    if cluster.get("insecure-skip-tls-verify") or not cluster.get("certificate-authority-data") or not user.get("client-certificate-data") or not user.get("client-key-data"):
        raise RuntimeError("The dedicated kubeconfig must verify kind CA and client certificates")
    nodes = json.loads(kube(env, "get", "nodes", "-o", "json"))["items"]
    if not nodes or any(not n["metadata"]["name"].startswith("orbitjob-console-e2e-") for n in nodes):
        raise RuntimeError("Dedicated kind node identity could not be verified")
    cluster_uid = json.loads(kube(env, "get", "namespace", "kube-system", "-o", "json"))["metadata"]["uid"]
    return env, cluster_uid


@contextlib.contextmanager
def forward(env, port, directory):
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", port))
        port = listener.getsockname()[1]
    with (directory / "port-forward.log").open("a") as log:
        child = subprocess.Popen(["kubectl", "--context", CONTEXT, "-n", NAMESPACE,
                                  "port-forward", "--address=127.0.0.1",
                                  "service/orbitjob-admin-api", f"{port}:8080"],
                                 env=env, stdout=log, stderr=log)
        try:
            for _ in range(100):
                if child.poll() is not None:
                    raise RuntimeError("Dedicated API port-forward exited")
                try:
                    with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                        break
                except OSError:
                    time.sleep(0.2)
            else:
                raise RuntimeError("Dedicated API port-forward did not become ready")
            yield f"http://127.0.0.1:{port}"
        finally:
            child.terminate()
            try:
                child.wait(timeout=10)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()


def api(origin, key, path, data=None, method=None, expected=(200, 201)):
    body = None if data is None else json.dumps(data).encode()
    request = urllib.request.Request(origin + "/api/v1/" + path, data=body,
        method=method or ("GET" if data is None else "POST"),
        headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open(request, timeout=30) as response:
            status, payload = response.status, response.read()
    except urllib.error.HTTPError as error:
        status, payload = error.code, error.read()
    if status not in expected:
        raise RuntimeError(f"{request.method} {path.split('?')[0]} returned {status}")
    return json.loads(payload) if payload else None


def definition_inventory(origin, key, collection):
    rows, seen = [], set()
    for page in range(1000):
        items = api(origin, key, f"{collection}?limit=100&offset={page * 100}")["items"]
        for row in items:
            identifier = str(row["id"])
            if identifier in seen:
                raise RuntimeError("Definition pagination repeated an ID; cleanup was not accepted")
            seen.add(identifier)
            rows.append(row)
        if len(items) < 100:
            return rows
    raise RuntimeError("Definition inventory exceeded its cleanup bound; credentials remain active")


def wait_for(description, probe, timeout=180):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        result = probe()
        if result:
            return result
        time.sleep(1)
    raise RuntimeError("Timed out waiting for " + description)


def helper(env, command, manifest, *extra):
    output = run(["go", "run", "./deploy/kind/console-fixture", command,
                  "--manifest", str(manifest), *extra], env)
    if output.strip():
        print(output.strip(), flush=True)


def pull_fixture_image(args, env, image):
    transport_error = re.compile(
        r"\bEOF\b|connection reset by peer|i/o timeout|TLS handshake timeout|"
        r"temporary failure in name resolution|context deadline exceeded", re.IGNORECASE,
    )
    for attempt in range(1, 4):
        result = subprocess.run(args, cwd=ROOT, env=env, text=True,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if result.returncode == 0:
            return
        transient = transport_error.search(result.stderr) is not None
        if not transient or attempt == 3:
            reason = "registry transport error" if transient else "Docker rejected the pull"
            # Registry and proxy diagnostics can contain private headers or URLs.
            raise RuntimeError(f"Could not pull fixture image {image}: {reason} (exit {result.returncode})")
        print(f"Retrying fixture image {image} after a registry transport error "
              f"({attempt} of 2 retries)", flush=True)
        time.sleep(attempt * 3)


def prepare_cri_image(env, node, image, architecture):
    inspect = ["docker", "exec", node, "crictl", "inspecti", image]
    pinned = "@" in image
    cached = pinned and subprocess.run(inspect, env=env, stdout=subprocess.PIPE,
                                       stderr=subprocess.PIPE).returncode == 0
    if not cached:
        pull_fixture_image(["docker", "exec", node, "crictl", "pull", "--pull-timeout=300s", image], env, image)
    observed = json.loads(run(inspect, env))
    if observed["info"]["imageSpec"]["architecture"] != architecture:
        raise RuntimeError("Fixture image architecture differs from the dedicated node: " + image)
    if pinned and image not in observed["status"].get("repoDigests", []):
        raise RuntimeError("Fixture image does not retain its pinned published digest: " + image)


def load_images(env):
    profile_path = env.get(PROFILE_ENV)
    mirrors = load_profile(profile_path).mirrors if profile_path else {}
    images = set()
    for filename in ("console-jobs.json", "console-workflows.json"):
        items = json.loads((ROOT / "deploy/kind/fixtures" / filename).read_text())["items"]
        images.update(item["spec"]["jobTemplate"]["image"] for item in items if item["kind"] == "ScheduledJob")
    nodes = json.loads(kube(env, "get", "nodes", "-o", "json"))["items"]
    architectures = {node["status"]["nodeInfo"]["architecture"] for node in nodes}
    if not nodes or len(architectures) != 1 or not architectures <= {"amd64", "arm64"}:
        raise RuntimeError("Console fixtures require one supported architecture across dedicated kind nodes")
    architecture = architectures.pop()
    platform = "linux/" + architecture
    for image in sorted(images):
        print("Loading fixture image on every dedicated node: " + image, flush=True)
        if image_registry(image) in mirrors:
            for node in nodes:
                prepare_cri_image(env, node["metadata"]["name"], image, architecture)
            continue
        pull_fixture_image(["docker", "pull", "--platform", platform, image], env, image)
        with tempfile.TemporaryDirectory(prefix="console-image-") as folder:
            archive = Path(folder) / "image.tar"
            run(["docker", "image", "save", "-o", str(archive), image], env)
            for node in nodes:
                with archive.open("rb") as stream:
                    result = subprocess.run(["docker", "exec", "--privileged", "-i", node["metadata"]["name"],
                        "ctr", "--namespace=k8s.io", "images", "import", "--platform", platform, "--digests", "-"],
                        env=env, stdin=stream, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
                if result.returncode:
                    raise RuntimeError("Fixture image import failed on a dedicated kind node")
                run(["docker", "exec", node["metadata"]["name"], "crictl", "inspecti", image], env)
    probe_images = re.findall(r'^const ProbeImage = "([^"]+)"$',
        (ROOT / "internal/core/app/projection/check.go").read_text(), re.MULTILINE)
    if len(probe_images) != 1 or not re.fullmatch(r"curlimages/curl@sha256:[0-9a-f]{64}", probe_images[0]):
        raise RuntimeError("Cannot resolve the Check probe's pinned image from its owning source")
    job_image = json.loads((ROOT / "deploy/kind/fixtures/console-images.json").read_text())["boundedJob"]
    if not re.fullmatch(r"docker\.io/library/busybox@sha256:[0-9a-f]{64}", job_image):
        raise RuntimeError("Bounded Job fixtures require a pinned BusyBox image")
    for node in nodes:
        name = node["metadata"]["name"]
        # Pull before timed execution; preserve each published index identity in CRI.
        for image in ("docker.io/" + probe_images[0], job_image):
            print(f"Preparing pinned fixture image on {name}: {image}", flush=True)
            prepare_cri_image(env, name, image, architecture)


def apply_fixtures(env, state, directory):
    owned = []
    for filename in ("console-jobs.json", "console-workflows.json"):
        listing = json.loads((ROOT / "deploy/kind/fixtures" / filename).read_text())
        for item in listing["items"]:
            metadata = item["metadata"]
            current = kube(env, "get", item["kind"], metadata["name"], "--ignore-not-found", "-o", "json")
            if current:
                raise RuntimeError("Fixture name already exists; prepare requires a fresh installation")
            metadata.setdefault("labels", {})[LABEL] = state["prefix"]
            result = json.loads(kube(env, "create", "-f", "-", "-o", "json", text=json.dumps(item)))
            owned.append({"kind": item["kind"], "name": metadata["name"], "uid": result["metadata"]["uid"]})
            private_json(directory / "owned-resources.json", owned)


def history(origin, state, directory, env):
    key = state["key"]
    def definition(kind, name):
        return wait_for(name, lambda: next((row for row in api(origin, key, kind + "?limit=100")["items"] if row["name"] == name), None))
    job = definition("jobs", "console-success")
    for _ in range(4):
        receipt = api(origin, key, f"jobs/{job['id']}/trigger", {})
        query = urllib.parse.urlencode({"occurrence_key": receipt["occurrence_key"]})
        wait_for("real Job history", lambda: any(row["phase"] == "Succeeded" for row in api(origin, key, "instances?" + query)["items"]))
    functions = read_private(directory / "m4-functions.json")["functions"]
    success = next(row for row in functions if row["case"] == "success")
    api(origin, key, f"functions/{success['id']}/invoke", method="POST")
    wait_for("real Function history", lambda: any(row["status"] == "success" for row in api(origin, key, f"functions/{success['id']}/runs")["items"]))
    workflow = definition("workflows", "console-m4-dag")
    receipt = api(origin, key, f"workflows/{workflow['id']}/runs", {})
    wait_for("real Workflow history", lambda: any(row["occurrence_key"] == receipt["occurrence_key"] and row["phase"] == "Failed" for row in api(origin, key, f"workflows/{workflow['id']}/runs")["items"]))
    # Give this existing UID a new immutable revision after its first execution.
    current = json.loads(kube(env, "get", "workflowjob", "console-m4-dag", "-o", "json"))
    kube(env, "patch", "workflowjob", "console-m4-dag", "--type=merge", "-p",
         json.dumps({"metadata": {"resourceVersion": current["metadata"]["resourceVersion"]}, "spec": {"timeoutSeconds": current["spec"]["timeoutSeconds"] + 1}}))
    wait_for("new Workflow revision", lambda: str(definition("workflows", "console-m4-dag")["id"]) != str(workflow["id"]))


def prepare(env, origin, directory, cluster_uid):
    credentials = directory / "credentials.json"
    if credentials.exists():
        raise RuntimeError("Existing credentials retained; use run/cleanup or a fresh state directory")
    load_images(env)
    secret = json.loads(kube(env, "get", "secret", "bootstrap-api-key", "-o", "json"))
    bootstrap = base64.b64decode(secret["data"]["api-key"]).decode()
    tenant = api(origin, bootstrap, "identity")["tenant_id"]
    try:
        helper(env, "credentials", credentials, "--tenant", tenant)
    finally:
        if credentials.exists():
            state = read_private(credentials)
            state["clusterUID"] = cluster_uid
            private_json(credentials, state)
    state = read_private(credentials)
    apply_fixtures(env, state, directory)
    helper(env, "seed", directory / "m4-functions.json", "--tenant", tenant,
           "--foreign-tenant", state["foreignTenantId"], "--group", state["groupId"], "--timeout", "5m")
    history(origin, state, directory, env)
    state["prepared"] = True
    state["preparedAt"] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    private_json(credentials, state)
    print("Prepared real Console fixtures; credentials retained privately at " + str(credentials))


def source_manifest():
    paths = [ROOT / path for path in (
        ".dockerignore", ".github/workflows/verification.yml", "Dockerfile", "Makefile", "go.mod", "go.sum",
        "scripts/console-installed.py", "scripts/registry_mirrors.py", "scripts/registry-mirror-kind.sh",
        "web/index.html", "web/installed.config.ts", "web/package.json", "web/package-lock.json",
        "web/tsconfig.json", "web/vite.config.ts",
    )]
    for parent in ("api", "charts/orbitjob", "cmd", "db/migrations", "deploy/kind", "internal",
                   "web/src", "web/public", "web/scripts", "web/installed-tests"):
        paths.extend(p for p in (ROOT / parent).rglob("*") if p.is_file())
    return {str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(paths)}


def report_tests(suites):
    for suite in suites:
        for spec in suite.get("specs", []):
            for test in spec.get("tests", []):
                yield spec, test
        yield from report_tests(suite.get("suites", []))


def test_passed(test):
    results = test.get("results", [])
    return (test.get("expectedStatus") == "passed" and len(results) == 1
            and results[0].get("retry") == 0 and results[0].get("status") == "passed")


def report_inventory(report):
    inventory = {}
    for spec, test in report_tests(report.get("suites", [])):
        file, spec_id, project = spec.get("file"), spec.get("id"), test.get("projectId")
        if not all(isinstance(value, str) for value in (file, spec_id, project)) or not file or not spec_id:
            raise ValueError("Invalid test identity in Playwright report")
        identity = (file, spec_id, project)
        if identity in inventory:
            raise ValueError("Duplicate test identity in Playwright report")
        inventory[identity] = test
    return inventory


def execute_playwright(args, env, output):
    output.mkdir(parents=True, exist_ok=True, mode=0o700)
    report = output / "report.json"
    report.unlink(missing_ok=True)
    # Playwright clears its output directory. Keep raw output private and outside it.
    with output.with_name(output.name + ".log").open("w") as log:
        result = subprocess.run(["npm", "run", "test:installed", "--", *args], cwd=ROOT / "web",
                                env=dict(env, ORBITJOB_CONSOLE_REPORT_DIR=str(output)),
                                stdout=log, stderr=subprocess.STDOUT)
    try:
        parsed = json.loads(report.read_text())
    except (FileNotFoundError, UnicodeError, json.JSONDecodeError):
        parsed = {}
    return result.returncode, parsed if isinstance(parsed, dict) else {}


def report_stats(stats):
    if not isinstance(stats, dict):
        return None
    # The raw reporter is private. Copy only scalar fields with known formats.
    safe = {key: stats[key] for key in ("expected", "unexpected", "flaky", "skipped")
            if type(stats.get(key)) is int and 0 <= stats[key] < 2**31}
    duration = stats.get("duration")
    if type(duration) in (int, float) and 0 <= duration < 2**31:
        safe["duration"] = duration
    start = stats.get("startTime")
    if isinstance(start, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z", start):
        safe["startTime"] = start
    return safe


def diagnostic_sources(source):
    paths = {}
    for path in source:
        if path.startswith("web/installed-tests/") and path.endswith(".ts"):
            paths[path.removeprefix("web/installed-tests/")] = path
            paths[str(ROOT / path)] = path
    return paths


def diagnostic_location(location, sources):
    if not isinstance(location, dict) or not isinstance(location.get("file"), str):
        return None
    file = sources.get(location["file"])
    line, column = location.get("line"), location.get("column")
    if file and all(type(value) is int and 0 < value < 100_000 for value in (line, column)):
        return {"file": file, "line": line, "column": column}
    return None


def assertion_matcher(message):
    if not isinstance(message, str):
        return None
    first_line = re.sub(r"\x1b\[[0-9;]*m", "", message.split("\n", 1)[0][:500])
    match = re.match(r"^(?:Error: )?(?:Timed out [0-9]+ms waiting for )?"
                     r"expect\((?:received|locator|page|response)\)\.(?:(not)\.)?([A-Za-z]+)\(", first_line)
    if match and match[2] in ASSERTION_MATCHERS:
        return "not." + match[2] if match[1] else match[2]
    return None


def test_failures(tests, sources):
    failures = []
    for index, (spec, test) in enumerate(tests, start=1):
        if test_passed(test):
            continue
        expected = test.get("expectedStatus")
        failure = {"testIndex": index, "expectedStatus": expected if expected in TEST_STATUSES else "unknown",
                   "results": []}
        location = diagnostic_location(spec, sources)
        if location:
            failure["definition"] = location
        for result in test.get("results", []):
            status = result.get("status")
            summary = {"status": status if status in TEST_STATUSES else "unknown"}
            duration = result.get("duration")
            if type(duration) in (int, float) and -1 <= duration < 2**31:
                summary["durationMs"] = duration
            errors = [diagnostic_error(error, sources, result.get("errorLocation") if error_index == 0 else None)
                      for error_index, error in enumerate(result.get("errors", []))]
            if not errors and isinstance(result.get("error"), dict):
                errors.append(diagnostic_error(result["error"], sources, result.get("errorLocation")))
            if errors:
                summary["errors"] = errors
            failure["results"].append(summary)
        failures.append(failure)
    return failures


def diagnostic_error(error, sources, fallback_location=None):
    # Never emit arbitrary error text, matcher values, selectors, or test titles.
    if not isinstance(error, dict):
        error = {}
    matcher = assertion_matcher(error.get("message"))
    entry = {"kind": "assertion", "matcher": matcher} if matcher else {"kind": "error"}
    location = diagnostic_location(error.get("location"), sources) or diagnostic_location(fallback_location, sources)
    if location:
        entry["location"] = location
    return entry


def run_suite(env, origin, directory, state, requested_specs):
    if not state.get("prepared") or state.get("retired"):
        raise RuntimeError("Prepare must complete before running the suite")
    source = source_manifest()
    diagnostic_paths = diagnostic_sources(source)
    run_directory = directory / "runs" / datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%S.%fZ")
    run_directory.mkdir(parents=True, mode=0o700)
    observed = json.loads(kube(env, "get", "pods", "-o", "json"))
    images = [{"pod": p["metadata"]["name"], "images": [c.get("imageID") for c in p.get("status", {}).get("containerStatuses", [])]}
              for p in observed["items"] if p["metadata"]["name"].startswith("orbitjob-")]
    receipt = {"context": CONTEXT, "clusterUID": state["clusterUID"], "source": source,
               "images": images, "imageEvidence": "Kubernetes container image IDs observed before execution",
               "specs": [], "completeSuite": False, "passed": False}
    receipt_path = run_directory / "verification.json"
    def record():
        private_json(receipt_path, receipt)
        private_json(directory / "verification.json", receipt)
    record()
    selected_env = dict(env, ORBITJOB_CONSOLE_CREDENTIALS=str(directory / "credentials.json"),
                        ORBITJOB_CONSOLE_URL=origin,
                        ORBITJOB_M3_EVIDENCE=str(run_directory / "monitoring-evidence.json"))
    exit_code, discovery = execute_playwright(["--list"], selected_env, run_directory / "discovery")
    inventory = report_inventory(discovery)
    if exit_code or discovery.get("errors") or not inventory:
        raise RuntimeError("Installed Console test discovery failed; inspect " + str(run_directory))
    discovered = {}
    for identity, test in inventory.items():
        spec = identity[0]
        if "web/installed-tests/" + spec not in source:
            raise RuntimeError("Playwright discovered a test outside the recorded installed suite")
        discovered.setdefault(spec, {})[identity] = test
    all_specs = [spec for spec in SPEC_ORDER if spec in discovered]
    all_specs.extend(sorted(discovered.keys() - set(all_specs)))
    specs = requested_specs or all_specs
    if len(set(specs)) != len(specs) or set(specs) - discovered.keys():
        raise RuntimeError("--spec must name distinct files from the discovered installed suite")
    receipt["discoveredTests"] = {spec: len(discovered[spec]) for spec in all_specs}
    record()
    failed_specs = []
    for spec in specs:
        output = run_directory / "results" / spec.removesuffix(".ts")
        print("Running " + spec, flush=True)
        file_filter = "^" + re.escape(str(ROOT / "web/installed-tests" / spec)) + "$"
        exit_code, parsed = execute_playwright([file_filter], selected_env, output)
        tests = list(report_tests(parsed.get("suites", [])))
        try:
            actual = report_inventory(parsed)
        except ValueError:
            actual = {}
        expected = discovered[spec]
        missing = expected.keys() - actual.keys()
        unexpected = actual.keys() - expected.keys()
        passed = (exit_code == 0 and not parsed.get("errors") and not missing and not unexpected
                  and all(test.get("expectedStatus") == "passed" for test in expected.values())
                  and all(test_passed(test) for test in actual.values()))
        row = {"file": spec, "exitCode": exit_code, "tests": len(tests),
               "missingTests": len(missing), "unexpectedTests": len(unexpected),
               "passed": passed, "stats": report_stats(parsed.get("stats"))}
        if not passed:
            failed_specs.append(spec)
            row["failures"] = test_failures(tests, diagnostic_paths)
            row["reportErrors"] = len(parsed.get("errors", []))
        receipt["specs"].append(row)
        record()
        if not passed:
            print(f"Installed Console failure in {spec} (exit {exit_code}, {len(tests)} tests, "
                  f"{len(missing)} missing, {len(unexpected)} unexpected, "
                  f"{row['reportErrors']} report errors)", flush=True)
            for failure in row["failures"]:
                print(json.dumps(failure, separators=(",", ":")), flush=True)
    if source_manifest() != source:
        raise RuntimeError("Console verification inputs changed during the run")
    if failed_specs:
        raise RuntimeError("Installed Console checks did not pass every test without skips: "
                           + ", ".join(failed_specs) + "; inspect " + str(run_directory))
    receipt["passed"] = True
    receipt["completeSuite"] = set(specs) == discovered.keys()
    record()
    print("Installed Console checks passed without skipped tests; receipt: " + str(receipt_path))


def cleanup(env, origin, directory, state):
    if state.get("retired"):
        print("Fixture credentials were already retired; historical evidence retained.")
        return
    if not state.get("authPrepared"):
        helper(env, "revoke-credentials", directory / "credentials.json")
        print("Incomplete credential transaction retired; no workload fixtures were prepared.")
        return
    key, prefix = state["key"], state["prefix"]
    # Stop recurring work created through the UI; retain its ledger and audit evidence.
    inventory = {collection: definition_inventory(origin, key, collection)
                 for collection in ("checks", "slos", "functions")}
    for collection in ("checks", "slos"):
        for row in inventory[collection]:
            if row["name"].startswith(prefix) and row["status"] != "paused":
                api(origin, key, f"{collection}/{row['id']}/pause", {"version": row["version"]})
    for row in inventory["functions"]:
        if row["name"].startswith(prefix) and row["status"] != "paused":
            detail = api(origin, key, f"functions/{row['id']}")
            fields = ("name", "description", "image", "command", "args", "timeout_seconds", "retry_limit", "history_success", "history_failed", "labels")
            body = {field: detail[field] for field in fields if field in detail}
            body.update(status="paused", expected_version=detail["version"])
            api(origin, key, f"functions/{row['id']}", body, method="PUT")
    manifest = directory / "m4-functions.json"
    if manifest.exists() and not read_private(manifest).get("cleaned"):
        helper(env, "cleanup", manifest, "--timeout", "5m")
    owned_path = directory / "owned-resources.json"
    owned = read_private(owned_path) if owned_path.exists() else []
    for resource in ("scheduledjobs", "workflowjobs"):
        for item in json.loads(kube(env, "get", resource, "-o", "json"))["items"]:
            metadata = item["metadata"]
            if metadata["name"].startswith(prefix) or metadata.get("labels", {}).get(LABEL) == prefix:
                owned.append({"kind": resource, "name": metadata["name"], "uid": metadata["uid"]})
    for item in owned:
        raw = kube(env, "get", item["kind"], item["name"], "--ignore-not-found", "-o", "json")
        if not raw:
            continue
        actual = json.loads(raw)["metadata"]
        if actual["uid"] != item["uid"]:
            raise RuntimeError("Cleanup refused a recreated fixture resource")
        plural = "scheduledjobs" if item["kind"].lower() in ("scheduledjob", "scheduledjobs") else "workflowjobs"
        path = f"/apis/workloads.orbitjob.io/v1alpha1/namespaces/{NAMESPACE}/{plural}/{item['name']}"
        options = {"apiVersion": "v1", "kind": "DeleteOptions", "preconditions":
                   {"uid": item["uid"], "resourceVersion": actual["resourceVersion"]}}
        kube(env, "delete", "--raw", path, "-f", "-", text=json.dumps(options))
    # Recorded keys use the public audited route first. The guarded owner helper
    # discovers interrupted writes through their transactional creation audits.
    latest = read_private(directory / "credentials.json")
    for identifier in latest.get("extraTenantKeyIDs", []):
        api(origin, key, f"api_keys/{identifier}/revoke", {}, expected=(200, 404))
    helper(env, "revoke-credentials", directory / "credentials.json")
    print("Fixture definitions retired and credentials revoked; cluster and historical evidence retained.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("prepare", "run", "cleanup"))
    parser.add_argument("--kubeconfig", required=True)
    parser.add_argument("--state-dir", default=str(ROOT / ".runtime/console-installed"))
    parser.add_argument("--port", type=int, default=18081)
    parser.add_argument("--spec", action="append", help="relative file name from Playwright discovery")
    options = parser.parse_args()
    os.umask(0o077)
    if not 0 <= options.port <= 65535:
        parser.error("--port must be 0..65535")
    directory = Path(options.state_dir).expanduser().resolve()
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    if directory.stat().st_mode & 0o077:
        raise RuntimeError("State directory must be private (0700)")
    if options.command == "cleanup" and not (directory / "credentials.json").exists():
        print("No credential manifest was created; there are no prepared fixtures to retire.")
        return
    env, cluster_uid = guard(options.kubeconfig)
    lock = directory / "harness.lock"
    descriptor = os.open(lock, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.close(descriptor)
    try:
        state = None
        if options.command != "prepare":
            state = read_private(directory / "credentials.json")
            if state.get("clusterUID") != cluster_uid:
                raise RuntimeError("State belongs to a different cluster instance")
        with forward(env, options.port, directory) as origin:
            if options.command == "prepare":
                prepare(env, origin, directory, cluster_uid)
            elif options.command == "run":
                run_suite(env, origin, directory, state, options.spec)
            else:
                cleanup(env, origin, directory, state)
    finally:
        lock.unlink()


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, ValueError, KeyError) as error:
        print("console-installed: " + str(error), file=sys.stderr)
        sys.exit(1)
