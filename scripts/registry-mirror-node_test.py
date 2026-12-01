"""Exercise node mirror management using only temporary local directories."""

from contextlib import redirect_stderr, redirect_stdout
import fcntl
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import sys
import tempfile
import unittest
from unittest import mock


SPEC = importlib.util.spec_from_file_location("registry_mirror_node", Path(__file__).with_name("registry-mirror-node.py"))
node = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = node
SPEC.loader.exec_module(node)


class NodeMirrorTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        self.root = self.directory / "certs.d"
        self.root.mkdir()
        self.journal = self.root / node.JOURNAL
        self.profile = self.directory / "profile.json"

    def call(self, command, mirrors=None, *, root=None):
        args = [command, "--hosts-dir", str(root or self.root)]
        if command == "apply":
            self.profile.write_text(json.dumps({"mirrors": mirrors}))
            args.extend(["--profile", str(self.profile)])
        output = io.StringIO()
        with redirect_stdout(output), redirect_stderr(output):
            code = node.main(args)
        return code, output.getvalue()

    def success(self, *args):
        code, output = self.call(*args)
        self.assertEqual(code, 0, output)
        return output

    def error(self, *args, **kwargs):
        code, output = self.call(*args, **kwargs)
        self.assertEqual(code, 1, output)
        return output

    def fixture(self, registry, contents):
        namespace = self.root / registry
        namespace.mkdir()
        path = namespace / "hosts.toml"
        path.write_bytes(contents)
        return path

    def test_switch_preserves_original_baselines_and_unrelated_entries(self):
        original = b'# original\r\nserver = "https://upstream.example"\r\n'
        source = self.fixture("docker.io", original)
        if os.geteuid() == 0:
            os.chown(source, 32123, 32124)
        source.chmod(0o640)
        initial = source.stat()
        cert = source.parent / "local-ca.crt"
        cert.write_bytes(b"local CA")
        default = self.fixture("_default", b'# existing fallback\n')
        added = self.root / "ghcr.io" / "hosts.toml"

        first = {"docker.io": "https://a.example", "ghcr.io": "https://b.example:8443"}
        self.assertIn("No routes managed", self.success("status"))
        self.success("apply", first)
        self.assertEqual(added.read_text(), node.render_hosts_toml(first["ghcr.io"]))
        self.assertEqual(stat.S_IMODE(self.journal.stat().st_mode), 0o600)
        updated = source.stat()
        self.assertEqual(stat.S_IMODE(updated.st_mode), 0o640)
        self.assertEqual((updated.st_uid, updated.st_gid), (initial.st_uid, initial.st_gid))
        self.assertIn("already applied", self.success("apply", first))
        self.assertEqual(source.stat().st_ino, updated.st_ino)
        self.assertIn("ghcr.io: managed (https://b.example:8443)", self.success("status"))

        self.success("apply", {"docker.io": "https://c.example"})
        self.assertFalse(added.parent.exists())
        self.assertIn('server = "https://c.example"', source.read_text())
        self.success("rollback")
        self.assertEqual(source.read_bytes(), original)
        after = source.stat()
        self.assertEqual(stat.S_IMODE(after.st_mode), 0o640)
        self.assertEqual((after.st_uid, after.st_gid), (initial.st_uid, initial.st_gid))
        self.assertFalse(self.journal.exists())
        self.assertIn("No routes managed", self.success("rollback"))
        self.assertEqual(default.read_bytes(), b'# existing fallback\n')
        self.assertEqual(cert.read_bytes(), b"local CA")

    def test_restores_missing_hosts_file_without_removing_existing_namespace(self):
        namespace = self.root / "docker.io"
        namespace.mkdir()
        certificate = namespace / "enterprise.crt"
        certificate.write_text("existing certificate")
        self.success("apply", {"docker.io": "https://mirror.example"})
        self.success("rollback")
        self.assertFalse((namespace / "hosts.toml").exists())
        self.assertEqual(certificate.read_text(), "existing certificate")

    def test_only_validates_safe_targets_before_writing(self):
        mirrors = {"docker.io": "https://mirror.example", "ghcr.io": "https://mirror.example"}
        initial = self.fixture("docker.io", b"original")
        self.error("apply", {**mirrors, "ghcr.io": "http://not-tls.example"})
        unsafe = self.root / "ghcr.io"
        elsewhere = self.directory / "unrelated"
        elsewhere.mkdir()
        unsafe.symlink_to(elsewhere, target_is_directory=True)
        self.error("apply", mirrors)
        self.assertEqual(list(elsewhere.iterdir()), [])
        unsafe.unlink()
        unsafe.mkdir()
        indirect = unsafe / "hosts.toml"
        indirect.symlink_to(initial)
        self.assertIn("regular file", self.error("apply", mirrors))
        indirect.unlink()
        os.link(initial, indirect)
        self.assertIn("one link", self.error("apply", mirrors))
        self.assertEqual(initial.read_bytes(), b"original")
        self.assertFalse(self.journal.exists())
        link = self.directory / "certs-link"
        link.symlink_to(self.root, target_is_directory=True)
        self.error("status", root=link)

    def test_drift_blocks_all_changes_and_keeps_the_recovery_journal(self):
        original = self.fixture("docker.io", b"original")
        original.chmod(0o644)
        mirrors = {"docker.io": "https://mirror.example", "ghcr.io": "https://mirror.example"}
        self.success("apply", mirrors)
        added = self.root / "ghcr.io" / "hosts.toml"
        journal = self.journal.read_bytes()
        configured = added.read_bytes()
        original.chmod(0o600)
        self.assertIn("drift", self.error("status"))
        self.assertIn("changed outside OrbitJob", self.error("rollback"))
        self.assertEqual(added.read_bytes(), configured)
        self.assertEqual(self.journal.read_bytes(), journal)

        original.chmod(0o644)
        sibling = added.parent / "admin.crt"
        sibling.write_text("new certificate")
        self.assertIn("files added", self.error("apply", mirrors))
        self.assertIn("files added", self.error("rollback"))
        self.assertEqual(sibling.read_text(), "new certificate")
        self.assertEqual(self.journal.read_bytes(), journal)

    def interrupted_apply(self, mirrors):
        install = node.install_directory

        def fail_second_registry(root, registry, before, after):
            if registry == "ghcr.io":
                raise OSError("simulated interruption")
            return install(root, registry, before, after)

        with mock.patch.object(node, "install_directory", side_effect=fail_second_registry):
            self.assertIn("simulated interruption", self.error("apply", mirrors))
        self.assertIn("Interrupted transaction", self.error("status"))

    def test_interrupted_apply_can_retry_the_same_profile(self):
        source = self.fixture("docker.io", b"prior")
        mirrors = {"docker.io": "https://mirror.example", "ghcr.io": "https://mirror.example"}
        self.interrupted_apply(mirrors)
        self.assertNotEqual(source.read_bytes(), b"prior")
        self.assertFalse((self.root / "ghcr.io").exists())
        self.assertIn("same profile", self.error("apply", {"docker.io": "https://other.example"}))
        self.assertIn("same profile", self.error("apply", {}))
        self.success("apply", mirrors)
        self.assertIn("ghcr.io: managed", self.success("status"))
        self.success("rollback")
        self.assertEqual(source.read_bytes(), b"prior")

    def test_interrupted_apply_can_roll_back_without_reapplying(self):
        mirrors = {"docker.io": "https://mirror.example", "ghcr.io": "https://mirror.example"}
        self.interrupted_apply(mirrors)
        self.assertTrue((self.root / "docker.io" / "hosts.toml").is_file())
        self.success("rollback")
        self.assertEqual(list(self.root.iterdir()), [])

    def test_rejects_unsafe_journal_and_concurrent_writers(self):
        self.journal.write_text("unrelated state")
        self.journal.chmod(0o600)
        self.assertIn("Invalid recovery journal", self.error("apply", {"docker.io": "https://mirror.example"}))
        self.assertEqual(self.journal.read_text(), "unrelated state")
        self.journal.unlink()
        with node.open_directory(self.root) as fd:
            fcntl.flock(fd, fcntl.LOCK_EX)
            self.assertIn("Another registry-mirror command", self.error("apply", {"docker.io": "https://mirror.example"}))
        self.assertEqual(list(self.root.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
