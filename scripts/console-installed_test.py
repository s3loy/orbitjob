"""Safety and result-contract tests; never connect to a cluster."""
import contextlib
import importlib.util
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest import mock

SPEC = importlib.util.spec_from_file_location("console_installed", Path(__file__).with_name("console-installed.py"))
harness = importlib.util.module_from_spec(SPEC)
with mock.patch.object(sys, "path", [str(Path(__file__).resolve().parent), *sys.path]):
    SPEC.loader.exec_module(harness)


def exact_filter(name):
    return "^" + re.escape(str(harness.ROOT / "web/installed-tests" / name)) + "$"


class HarnessTest(unittest.TestCase):
    def test_prepare_pinned_image_pulls_the_exact_reference_only_when_missing(self):
        image = "docker.io/library/busybox@sha256:" + "a" * 64
        node = "orbitjob-console-e2e-control-plane"
        inspect = ["docker", "exec", node, "crictl", "inspecti", image]
        pull = ["docker", "exec", node, "crictl", "pull", "--pull-timeout=300s", image]
        observed = json.dumps({"info": {"imageSpec": {"architecture": "arm64"}},
                               "status": {"repoDigests": [image]}})
        for cached in (False, True):
            with self.subTest(cached=cached), \
                    mock.patch.object(harness.subprocess, "run", return_value=SimpleNamespace(returncode=int(not cached))) as lookup, \
                    mock.patch.object(harness, "pull_fixture_image") as pull_image, \
                    mock.patch.object(harness, "run", return_value=observed) as run:
                harness.prepare_cri_image({}, node, image, "arm64")
            self.assertEqual(lookup.call_args.args[0], inspect)
            run.assert_called_once_with(inspect, {})
            if cached:
                pull_image.assert_not_called()
            else:
                pull_image.assert_called_once_with(pull, {}, image)

    def test_fixture_pull_recovers_from_a_registry_transport_error(self):
        args = ["docker", "pull", "busybox:1.37"]
        transport_failure = SimpleNamespace(returncode=1, stderr="registry request: EOF; private query")
        success = SimpleNamespace(returncode=0, stderr="")
        with mock.patch.object(harness.subprocess, "run", side_effect=[transport_failure, success]) as run, \
                mock.patch.object(harness.time, "sleep") as sleep, \
                contextlib.redirect_stdout(io.StringIO()) as output:
            harness.pull_fixture_image(args, {}, "busybox:1.37")
        self.assertEqual(run.call_count, 2)
        sleep.assert_called_once_with(3)
        self.assertNotIn("private query", output.getvalue())

    def test_fixture_pull_stops_at_permanent_errors_and_exhausted_retries(self):
        args = ["docker", "pull", "busybox:1.37"]
        for stderr, reason, count in (("manifest unknown; private query", "Docker rejected the pull", 1),
                                      ("TLS handshake timeout; private query", "registry transport error", 3)):
            with self.subTest(reason=reason), \
                    mock.patch.object(harness.subprocess, "run", return_value=SimpleNamespace(
                        returncode=1, stderr=stderr,
                    )) as run, \
                    mock.patch.object(harness.time, "sleep"), \
                    contextlib.redirect_stdout(io.StringIO()) as output:
                with self.assertRaisesRegex(RuntimeError, reason) as error:
                    harness.pull_fixture_image(args, {}, "busybox:1.37")
                self.assertEqual(run.call_count, count)
                self.assertNotIn("private query", str(error.exception))
                self.assertNotIn("private query", output.getvalue())

    def test_prepare_pinned_image_rejects_wrong_architecture_or_repository_digest(self):
        image = "docker.io/library/busybox@sha256:" + "a" * 64
        for error, architecture, digest in (("architecture", "amd64", image),
                                            ("digest", "arm64", "docker.io/library/busybox@sha256:" + "b" * 64)):
            observed = json.dumps({"info": {"imageSpec": {"architecture": architecture}},
                                   "status": {"repoDigests": [digest]}})
            with self.subTest(error=error), \
                    mock.patch.object(harness.subprocess, "run", return_value=SimpleNamespace(returncode=0)), \
                    mock.patch.object(harness, "run", return_value=observed):
                with self.assertRaisesRegex(RuntimeError, error):
                    harness.prepare_cri_image({}, "orbitjob-console-e2e-control-plane", image, "arm64")

    def test_mirrored_fixture_image_rejects_wrong_architecture_for_a_tag(self):
        observed = json.dumps({"info": {"imageSpec": {"architecture": "amd64"}}})
        with mock.patch.object(harness, "pull_fixture_image"), \
                mock.patch.object(harness, "run", return_value=observed):
            with self.assertRaisesRegex(RuntimeError, "architecture"):
                harness.prepare_cri_image({}, "orbitjob-console-e2e-control-plane", "busybox:1.37", "arm64")

    def test_load_images_routes_mutable_tags_by_registry_and_keeps_pinned_references(self):
        nodes = ["orbitjob-console-e2e-control-plane", "orbitjob-console-e2e-worker"]
        inventory = json.dumps({"items": [{"metadata": {"name": node}, "status": {
            "nodeInfo": {"architecture": "arm64"},
        }} for node in nodes]})
        tag = "busybox:1.37"

        def run(args, env):
            if args[:3] == ["docker", "image", "save"]:
                Path(args[4]).touch()
                return ""
            self.assertEqual(args[3:5], ["crictl", "inspecti"])
            digest = args[-1]
            return json.dumps({"info": {"imageSpec": {"architecture": "arm64"}},
                               "status": {"repoDigests": [digest] if "@" in digest else []}})

        def raw_run(args, **kwargs):
            return SimpleNamespace(returncode=int("inspecti" in args))

        for registry in (None, "quay.io", "docker.io"):
            env = {} if registry is None else {harness.PROFILE_ENV: "/fixture/mirrors.json"}
            mirrors = {} if registry is None else {registry: "https://mirror.example"}
            with self.subTest(registry=registry), \
                    mock.patch.object(harness, "load_profile", return_value=SimpleNamespace(mirrors=mirrors)) as profile, \
                    mock.patch.object(harness, "kube", return_value=inventory), \
                    mock.patch.object(harness, "run", side_effect=run) as execute, \
                    mock.patch.object(harness, "pull_fixture_image") as pull, \
                    mock.patch.object(harness.subprocess, "run", side_effect=raw_run) as raw, \
                    contextlib.redirect_stdout(io.StringIO()):
                harness.load_images(env)

            if registry is None:
                profile.assert_not_called()
            else:
                profile.assert_called_once_with(env[harness.PROFILE_ENV])
            pulls = [call.args[0] for call in pull.call_args_list]
            tag_pulls = [args for args in pulls if args[-1] == tag]
            imports = [call.args[0] for call in raw.call_args_list if "import" in call.args[0]]
            if registry == "docker.io":
                self.assertEqual(tag_pulls, [["docker", "exec", node, "crictl", "pull", "--pull-timeout=300s", tag]
                                             for node in nodes])
                self.assertEqual(imports, [])
            else:
                self.assertEqual(tag_pulls, [["docker", "pull", "--platform", "linux/arm64", tag]])
                self.assertEqual([args[4] for args in imports], nodes)

            inspections = [call.args[0] for call in execute.call_args_list if call.args[0][3:5] == ["crictl", "inspecti"]]
            for node in nodes:
                self.assertIn(["docker", "exec", node, "crictl", "inspecti", tag], inspections)
                pinned = [args for args in pulls if args[2] == node and args[-1] != tag]
                self.assertEqual([args[-1].split("@sha256:")[0] for args in pinned],
                                 ["docker.io/curlimages/curl", "docker.io/library/busybox"])
                for args in pinned:
                    self.assertEqual(args[:6], ["docker", "exec", node, "crictl", "pull", "--pull-timeout=300s"])
                    self.assertIn(["docker", "exec", node, "crictl", "inspecti", args[-1]], inspections)

    def test_cleanup_retires_owned_definitions_after_the_first_page(self):
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            state = {"key": "fixture-key", "prefix": "console-installed-123", "authPrepared": True}
            harness.private_json(directory / "credentials.json", state)
            calls = []

            def api(origin, key, path, data=None, method=None, **kwargs):
                calls.append((path, data, method))
                if "?" in path:
                    collection, query = path.split("?")
                    offset = int(dict(part.split("=") for part in query.split("&"))["offset"])
                    if offset == 0:
                        return {"items": [{"id": n, "name": "unrelated", "status": "active"}
                                          for n in range(100)]}
                    self.assertEqual(offset, 100)
                    return {"items": [{"id": 101, "name": state["prefix"] + "-" + collection,
                                       "status": "active", "version": 4}]}
                if path == "functions/101" and data is None:
                    return {"name": state["prefix"] + "-functions", "image": "fixture:1", "version": 4}
                return {}

            with mock.patch.object(harness, "api", side_effect=api), \
                    mock.patch.object(harness, "kube", return_value='{"items":[]}'), \
                    mock.patch.object(harness, "helper") as helper:
                harness.cleanup({}, "http://fixture", directory, state)
            helper.assert_called_once_with({}, "revoke-credentials", directory / "credentials.json")
            writes = [(path, data, method) for path, data, method in calls if data is not None]
            self.assertEqual(writes, [("checks/101/pause", {"version": 4}, None),
                                      ("slos/101/pause", {"version": 4}, None),
                                      ("functions/101", {"name": state["prefix"] + "-functions",
                                                         "image": "fixture:1", "status": "paused",
                                                         "expected_version": 4}, "PUT")])

    def test_incomplete_definition_inventory_never_retires_credentials(self):
        for failure in ("request", "repeated-page"):
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as folder:
                directory = Path(folder)
                state = {"key": "fixture-key", "prefix": "console-installed-123", "authPrepared": True}
                harness.private_json(directory / "credentials.json", state)
                first = {"items": [{"id": n, "name": state["prefix"], "status": "active", "version": 1}
                                   for n in range(100)]}
                second = RuntimeError("page failed") if failure == "request" else first
                with mock.patch.object(harness, "api", side_effect=[first, second]) as api, \
                        mock.patch.object(harness, "kube") as kube, \
                        mock.patch.object(harness, "helper") as helper:
                    with self.assertRaises(RuntimeError):
                        harness.cleanup({}, "http://fixture", directory, state)
                self.assertEqual(api.call_count, 2)
                helper.assert_not_called()
                kube.assert_not_called()
                self.assertFalse(harness.read_private(directory / "credentials.json").get("retired", False))

    def test_atomic_credentials_are_private_and_do_not_follow_old_temp_symlink(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "credentials.json"
            victim = Path(folder) / "unrelated"
            victim.write_text("retain")
            path.with_suffix(".json.tmp").symlink_to(victim)
            harness.private_json(path, {"prepared": False})
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            self.assertEqual(harness.read_private(path), {"prepared": False})
            self.assertEqual(victim.read_text(), "retain")
            path.chmod(0o644)
            with self.assertRaisesRegex(RuntimeError, "private regular"):
                harness.read_private(path)

    def test_reports_refuse_missing_skipped_expected_failure_and_retried_tests(self):
        def test(expected="passed", statuses=("passed",), retry_offset=0):
            return {"expectedStatus": expected, "results": [
                {"status": status, "retry": retry_offset + index} for index, status in enumerate(statuses)]}
        self.assertTrue(harness.test_passed(test()))
        self.assertFalse(harness.test_passed(test(statuses=())))
        self.assertFalse(harness.test_passed(test("skipped", ("skipped",))))
        self.assertFalse(harness.test_passed(test("failed", ("failed",))))
        self.assertFalse(harness.test_passed(test(statuses=("failed", "passed"))))
        self.assertFalse(harness.test_passed(test(retry_offset=1)))

    def test_guard_refuses_remote_unverified_and_wrong_cluster_before_kube_reads(self):
        with tempfile.TemporaryDirectory() as folder:
            config_path = Path(folder) / "kubeconfig"
            config_path.write_text("fixture")
            valid = {"current-context": harness.CONTEXT,
                     "clusters": [{"cluster": {"server": "https://127.0.0.1:1234", "certificate-authority-data": "ca"}}],
                     "users": [{"user": {"client-certificate-data": "cert", "client-key-data": "key"}}]}
            for field, value in (("server", "https://production.example"), ("insecure-skip-tls-verify", True), ("certificate-authority-data", "")):
                bad = json.loads(json.dumps(valid))
                bad["clusters"][0]["cluster"][field] = value
                with mock.patch.object(harness, "run", side_effect=["orbitjob-console-e2e\n", json.dumps(bad)]), mock.patch.object(harness, "kube") as kube:
                    with self.assertRaises(RuntimeError):
                        harness.guard(config_path)
                    kube.assert_not_called()
            with mock.patch.object(harness, "run", return_value="orbitjob-dev\n"), mock.patch.object(harness, "kube") as kube:
                with self.assertRaises(RuntimeError):
                    harness.guard(config_path)
                kube.assert_not_called()

    def test_cleanup_without_credentials_never_connects(self):
        with tempfile.TemporaryDirectory() as folder, mock.patch.object(harness, "guard") as guard:
            with mock.patch("sys.argv", ["console-installed.py", "cleanup", "--kubeconfig", "/unavailable", "--state-dir", folder]):
                harness.main()
            guard.assert_not_called()

    def test_suite_records_later_specs_after_a_failed_report_and_still_fails(self):
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            specs = ["first.spec.ts", "second.spec.ts"]
            definition = "web/installed-tests/first.spec.ts"
            helper = "web/installed-tests/cancellation-evidence.ts"
            third = "unselected.spec.ts"
            source = {f"web/installed-tests/{spec}": "source-digest" for spec in [*specs, third]}
            source[helper] = "helper-digest"
            observed = {"items": [{"metadata": {"name": "orbitjob-api"}, "status": {
                "containerStatuses": [{"imageID": "sha256:installed-image"}]}}]}
            sentinel = "UNTRUSTED-CREDENTIAL-AND-FIXTURE-PAYLOAD"
            log = io.StringIO()
            (directory / "monitoring-evidence.json").write_text(sentinel)

            def execute(args, **kwargs):
                output = Path(kwargs["env"]["ORBITJOB_CONSOLE_REPORT_DIR"])
                if args[-1] == "--list":
                    listing = [{"file": spec, "id": spec, "tests": [
                        {"projectId": "", "expectedStatus": "passed", "results": []}
                    ]} for spec in [*specs, third]]
                    (output / "report.json").write_text(json.dumps({"suites": [{"specs": listing}]}))
                    return SimpleNamespace(returncode=0)
                spec = next(name for name in specs if args[-1] == exact_filter(name))
                passed = spec == specs[1]
                result = {"status": "passed" if passed else "failed", "retry": 0, "duration": 1123.25}
                if not passed:
                    result.update(errors=[{
                        "message": f"Error: \x1b[2mexpect(received).toBe(expected)\x1b[22m\nReceived: {sentinel}",
                        "location": {"file": str(harness.ROOT / helper), "line": 25, "column": 12},
                        "actual": sentinel, "expected": sentinel,
                    }, {
                        "message": f"Error: expect(locator).untrustedMatcher({sentinel})",
                        "location": {"file": sentinel, "line": 24, "column": 12},
                    }], annotations=[{"description": sentinel}], stdout=[{"text": sentinel}])
                report = {"suites": [{"specs": [{"title": sentinel, "file": spec, "line": 15, "id": spec,
                    "column": 1, "tests": [{"projectId": "", "expectedStatus": "passed", "results": [result]}]}]}],
                    "stats": {"expected": int(passed), "unexpected": int(not passed),
                              "duration": 1123.25, "startTime": sentinel, "unknown": sentinel}}
                evidence = Path(kwargs["env"]["ORBITJOB_M3_EVIDENCE"])
                self.assertEqual(evidence, output.parents[1] / "monitoring-evidence.json")
                self.assertFalse(evidence.exists())
                (output / "report.json").write_text(json.dumps(report))
                kwargs["stdout"].write(sentinel)
                return SimpleNamespace(returncode=0 if passed else 1)

            with mock.patch.object(harness, "source_manifest", return_value=source), \
                    mock.patch.object(harness, "kube", return_value=json.dumps(observed)), \
                    mock.patch.object(harness.subprocess, "run", side_effect=execute) as execute_mock, \
                    contextlib.redirect_stdout(log):
                with self.assertRaisesRegex(RuntimeError, "first.spec.ts"):
                    harness.run_suite({}, "http://127.0.0.1:8080", directory,
                                      {"prepared": True, "clusterUID": "cluster-uid"}, specs)

            self.assertEqual([call.args[0][-1] for call in execute_mock.call_args_list],
                             ["--list", *[exact_filter(name) for name in specs]])
            failure = {
                "testIndex": 1, "expectedStatus": "passed",
                "definition": {"file": definition, "line": 15, "column": 1},
                "results": [{"status": "failed", "durationMs": 1123.25, "errors": [
                    {"kind": "assertion", "matcher": "toBe",
                     "location": {"file": helper, "line": 25, "column": 12}},
                    {"kind": "error"},
                ]}],
            }
            self.assertNotIn(sentinel, log.getvalue())
            self.assertIn(failure, [
                json.loads(line)
                for line in log.getvalue().splitlines() if line.startswith("{")
            ])
            receipts = [directory / "verification.json", *directory.glob("runs/*/verification.json")]
            self.assertEqual(len(receipts), 2)
            for path in receipts:
                self.assertNotIn(sentinel, path.read_text())
                receipt = harness.read_private(path)
                self.assertFalse(receipt["passed"])
                self.assertFalse(receipt["completeSuite"])
                self.assertEqual(receipt["source"], source)
                self.assertEqual(receipt["images"], [{"pod": "orbitjob-api", "images": ["sha256:installed-image"]}])
                self.assertEqual([(row["file"], row["passed"]) for row in receipt["specs"]],
                                 [(specs[0], False), (specs[1], True)])
                self.assertEqual(receipt["specs"][0]["failures"], [failure])
                self.assertEqual(receipt["specs"][0]["stats"], {"expected": 0, "unexpected": 1, "duration": 1123.25})

    def test_default_suite_runs_new_files_and_rejects_silent_same_count_substitution(self):
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)
            prepared = {"prepared": True, "clusterUID": "cluster-uid"}
            spec = "new-feature.spec.ts"
            source = {f"web/installed-tests/{spec}": "source-hash"}

            def report(spec_id):
                row = {"file": spec, "id": spec_id, "tests": [{"projectId": "",
                    "expectedStatus": "passed", "results": [{"retry": 0, "status": "passed"}]}]}
                return {"suites": [{"specs": [row]}]}

            for replacement in ("different", "original"):
                with mock.patch.object(harness, "source_manifest", return_value=source), \
                        mock.patch.object(harness, "kube", return_value='{"items": []}'), \
                        mock.patch.object(harness, "execute_playwright",
                                          side_effect=[(0, report("original")), (0, report(replacement))]) as execute:
                    if replacement == "original":
                        harness.run_suite({}, "http://127.0.0.1:8080", directory, prepared, None)
                    else:
                        with self.assertRaisesRegex(RuntimeError, spec):
                            harness.run_suite({}, "http://127.0.0.1:8080", directory, prepared, None)
                self.assertEqual([call.args[0] for call in execute.call_args_list],
                                 [["--list"], [exact_filter(spec)]])
                receipt = harness.read_private(directory / "verification.json")
                self.assertEqual(receipt["completeSuite"], replacement == "original")
                self.assertEqual(receipt["passed"], replacement == "original")
                self.assertEqual(receipt["specs"][0]["missingTests"], int(replacement != "original"))
                self.assertEqual(receipt["specs"][0]["unexpectedTests"], int(replacement != "original"))

    def test_suite_keeps_failed_receipt_when_sources_change_after_passed_specs(self):
        with tempfile.TemporaryDirectory() as folder:
            directory = Path(folder)

            def execute(args, **kwargs):
                output = Path(kwargs["env"]["ORBITJOB_CONSOLE_REPORT_DIR"])
                (output / "report.json").write_text(json.dumps({"suites": [{"specs": [{
                    "file": "one.spec.ts", "id": "one", "tests": [{"projectId": "",
                    "expectedStatus": "passed", "results": [{"retry": 0, "status": "passed"}]}]}]}]}))
                return SimpleNamespace(returncode=0)

            source_path = "web/installed-tests/one.spec.ts"
            with mock.patch.object(harness, "source_manifest", side_effect=[{source_path: "before"}, {source_path: "after"}]), \
                    mock.patch.object(harness, "kube", return_value='{"items": []}'), \
                    mock.patch.object(harness.subprocess, "run", side_effect=execute):
                with self.assertRaisesRegex(RuntimeError, "inputs changed"):
                    harness.run_suite({}, "http://127.0.0.1:8080", directory,
                                      {"prepared": True, "clusterUID": "cluster-uid"}, ["one.spec.ts"])
            self.assertFalse(harness.read_private(directory / "verification.json")["passed"])


if __name__ == "__main__":
    unittest.main()
