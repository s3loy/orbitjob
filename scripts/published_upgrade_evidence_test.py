import json
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]

RUN_CHECK = r"""
source "$root/deploy/kind/published-upgrade.sh"
upgrade_namespace=orbitjob-tasks
namespace=orbitjob
upgrade_port=1234
namespace_uid=namespace-uid
old_migrations=6
migration_count=33
published_version=v0.2.1
published_revision=published-revision
tag=candidate
ORBITJOB_UPGRADE_RECEIPT="$workdir/receipt.json"
assert_eq() { [[ -n $1 && $1 == "$2" ]] || exit 1; }
kubectl() {
  case "$*" in
    *'get deployment orbitjob-operator'*) echo private-registry-task ;;
    *'get job job-name-12 -o json'*)
      account=private-registry-task; [[ $scenario != wrong-job-account ]] || account=default
      printf '{"metadata":{"uid":"job-12"},"spec":{"template":{"spec":{"serviceAccountName":"%s","automountServiceAccountToken":false}}}}\n' "$account" ;;
    *'get pods -l batch.kubernetes.io/controller-uid=job-12 -o json'*)
      account=private-registry-task; [[ $scenario != wrong-pod-account ]] || account=default
      automount=false; [[ $scenario != pod-token-mounted ]] || automount=true
      if [[ $scenario == missing-pods ]]; then echo '{"items":[]}'; else
        printf '{"items":[{"metadata":{"ownerReferences":[{"kind":"Job","uid":"job-12","controller":true}]},"spec":{"serviceAccountName":"%s","automountServiceAccountToken":%s}}]}\n' "$account" "$automount"
      fi ;;
    *'get namespace orbitjob-tasks'*) echo namespace-uid ;;
    *'get scheduledjob published-upgrade-history'*activeRevision*) echo 7 ;;
    *'get scheduledjob published-upgrade-history'*metadata.uid*) echo source-uid ;;
    *) return 1 ;;
  esac
}
psql_exec() { echo historical-ledger; }
start_upgrade_api() { :; }
stop_upgrade_api() { :; }
upgrade_api() {
  case "${!#}" in
    */trigger)
      if [[ $* == *upgrade-before* ]]; then key=before; else key=after; fi
      printf '{"namespace":"orbitjob-tasks","trigger":"Manual","created":true,"occurrence_key":"%s"}\n' "$key" ;;
    */instances)
      if [[ $* == *occurrence_key=before* ]]; then key=before; else key=after; fi
      cat "$workdir/$key-list.json" ;;
    */instances/*) url=${!#}; cat "$workdir/detail-${url##*/}.json" ;;
    *) return 1 ;;
  esac
}
run_upgrade_job 7 upgrade-before >"$workdir/published-run.json"
psql_exec >"$workdir/published-ledger"
verify_published_history
record_published_upgrade
"""

MIGRATION_CHECK = r"""
source "$root/deploy/kind/verify-failed-migration.sh"
release=orbitjob
namespace=orbitjob
helm_args=(-n orbitjob)
expected_max=33
assert_eq() { [[ -n $1 && $1 == "$2" ]] || { echo "$3" >&2; exit 1; }; }
helm() {
  case "$1" in
    get) echo '{"revision":3}' ;;
    upgrade) [[ -f "$workdir/chart/migrations/0034_fail.up.sql" ]]; return 1 ;;
    *) return 1 ;;
  esac
}
kubectl() {
  case "$*" in
    *'wait --for=condition=Failed job/orbitjob-migrate-4 --timeout=1m') [[ $scenario != before-hook ]] ;;
    *'get job orbitjob-migrate-4'*metadata.uid*) echo hook-uid ;;
    *'logs -l batch.kubernetes.io/controller-uid=hook-uid -c migrate --tail=-1')
      case "$scenario" in
        wrong-version) echo 'apply migration 0033_wrong: pq: division by zero' ;;
        other-error) echo 'apply migration 0034_fail: pq: permission denied' ;;
        *) echo 'apply migration 0034_fail: pq: division by zero' ;;
      esac ;;
    *) return 1 ;;
  esac
}
psql_exec() {
  case "$1" in
    *'schema_migrations WHERE version=34') if [[ $scenario == applied ]]; then echo 1; else echo 0; fi ;;
    *failure_probe*) if [[ $scenario == table-retained ]]; then echo f; else echo t; fi ;;
    *) return 1 ;;
  esac
}
verify_failed_migration
"""


def run_check(body, workdir, scenario="normal"):
    return subprocess.run(
        ["bash", "-c", 'set -euo pipefail\nroot=$1; workdir=$2; scenario=$3\n' + body,
         "upgrade-evidence", str(ROOT), str(workdir), scenario],
        capture_output=True, text=True, timeout=10,
    )


def run_detail(run_id, occurrence):
    return {
        "id": run_id, "revision_id": 7, "occurrence_key": occurrence,
        "source_uid": "source-uid", "phase": "Succeeded",
        "attempts": [{"run_id": run_id, "attempt_number": 1,
                      "kubernetes_job_name": f"job-name-{run_id}",
                      "kubernetes_job_uid": f"job-{run_id}"}],
    }


class PublishedUpgradeEvidenceTests(unittest.TestCase):
    def test_run_evidence(self):
        for scenario in ("normal", "old-detail", "wrong-source", "wrong-revision",
                         "wrong-attempt", "wrong-occurrence", "same-job",
                         "wrong-job-account", "wrong-pod-account", "pod-token-mounted", "missing-pods"):
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory() as tmp:
                directory = Path(tmp)
                old = run_detail(11, "before")
                new = run_detail(12, "after")
                new_detail = json.loads(json.dumps(new))
                if scenario == "old-detail":
                    new_detail = old
                elif scenario == "wrong-source":
                    new["source_uid"] = new_detail["source_uid"] = "other-source"
                elif scenario == "wrong-revision":
                    new["revision_id"] = new_detail["revision_id"] = 9
                elif scenario == "wrong-attempt":
                    new_detail["attempts"][0]["run_id"] = 11
                elif scenario == "same-job":
                    new_detail["attempts"][0]["kubernetes_job_uid"] = "job-11"
                elif scenario == "wrong-occurrence":
                    new_detail["occurrence_key"] = "other-trigger"

                for key, value in (("before-list", {"items": [old]}), ("after-list", {"items": [new]}),
                                   ("detail-11", old), ("detail-12", new_detail)):
                    (directory / f"{key}.json").write_text(json.dumps(value))
                result = run_check(RUN_CHECK, directory, scenario)
                receipt = directory / "receipt.json"
                if scenario == "normal":
                    self.assertEqual(result.returncode, 0, result.stderr)
                    data = json.loads(receipt.read_text())
                    self.assertEqual(data["preservedRun"]["id"], 11)
                    self.assertEqual(data["candidateRun"]["job_uid"], "job-12")
                else:
                    self.assertNotEqual(result.returncode, 0, result.stdout)
                    self.assertFalse(receipt.exists())

    def test_receipt_requires_three_distinct_execution_identifiers(self):
        check = '''
source "$root/deploy/kind/published-upgrade.sh"
published_version=v0.2.1; published_revision=published-revision; namespace_uid=namespace-uid
tag=candidate; old_migrations=6; migration_count=33; ORBITJOB_UPGRADE_RECEIPT=$workdir/receipt.json
record_published_upgrade
'''
        for field in ("id", "occurrence_key", "job_uid", "source_uid"):
            with self.subTest(field=field), tempfile.TemporaryDirectory() as tmp:
                directory = Path(tmp)
                old = {"id": 11, "occurrence_key": "before", "job_uid": "job-11", "source_uid": "fixture"}
                new = {"id": 12, "occurrence_key": "after", "job_uid": "job-12", "source_uid": "fixture"}
                new[field] = "different-fixture" if field == "source_uid" else old[field]
                (directory / "published-run.json").write_text(json.dumps(old))
                (directory / "candidate-run.json").write_text(json.dumps(new))
                result = run_check(check, directory)
                self.assertNotEqual(result.returncode, 0)
                self.assertIn("expected distinct runs", result.stderr)
                self.assertFalse((directory / "receipt.json").exists())

    def test_failure_must_come_from_the_injected_migration(self):
        for scenario in ("normal", "before-hook", "wrong-version", "other-error", "applied", "table-retained"):
            with self.subTest(scenario=scenario), tempfile.TemporaryDirectory() as tmp:
                result = run_check(MIGRATION_CHECK, Path(tmp), scenario)
                self.assertEqual(result.returncode == 0, scenario == "normal", result.stderr)


if __name__ == "__main__":
    unittest.main()
