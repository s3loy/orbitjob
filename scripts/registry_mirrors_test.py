"""Check mirror profile parsing and resolved image references without network access."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from registry_mirrors import fetch_reference, image_registry, kind_config, load_profile, render_directory


class RegistryMirrorsTest(unittest.TestCase):
    def load(self, text, directory):
        profile = Path(directory) / "profile.json"
        profile.write_text(text)
        return load_profile(profile)

    def test_profile_preserves_digest_and_unmapped_reference(self):
        digest = "sha256:" + "a" * 64
        with tempfile.TemporaryDirectory() as directory:
            profile = self.load(json.dumps({
                "mirrors": {"docker.io": "https://registry.example:8443/"},
                "kindNodeImage": "kindest/node:v1.37.0",
            }), directory)
        self.assertEqual(image_registry("busybox:1.37"), "docker.io")
        self.assertEqual(fetch_reference(profile, "busybox:1.37"), "registry.example:8443/library/busybox:1.37")
        self.assertEqual(fetch_reference(profile, f"registry-1.docker.io/busybox@{digest}"),
                         f"registry.example:8443/library/busybox@{digest}")
        self.assertEqual(fetch_reference(profile, "ghcr.io/s3loy/orbitjob-operator:dev"),
                         "ghcr.io/s3loy/orbitjob-operator:dev")
        self.assertEqual(fetch_reference(profile, profile.kind_node_image), "registry.example:8443/kindest/node:v1.37.0")

    def test_invalid_endpoint_does_not_echo_credentials_or_render(self):
        with tempfile.TemporaryDirectory() as directory:
            for origin in ("http://registry.example", "https://cache", "https://registry.example/path",
                           "https://private-user:private-value@registry.example", "https://registry.example?query"):
                with self.subTest(origin=origin), self.assertRaises(ValueError) as error:
                    self.load(json.dumps({"mirrors": {"docker.io": origin}}), directory)
                self.assertNotIn("private-value", str(error.exception))
            with self.assertRaisesRegex(ValueError, "duplicate"):
                self.load('{"mirrors":{"docker.io":"https://a.example","docker.io":"https://b.example"}}', directory)

    def test_render_uses_only_selected_origin(self):
        with tempfile.TemporaryDirectory() as directory:
            profile = self.load('{"mirrors":{"docker.io":"https://registry.example"}}', directory)
            render_directory(profile, Path(directory) / "output")
            output = Path(directory) / "output/docker.io/hosts.toml"
            self.assertEqual(output.read_text(), '# Managed by OrbitJob registry mirrors.\n'
                                                 'server = "https://registry.example"\n')
            with self.assertRaisesRegex(ValueError, "empty directory"):
                render_directory(profile, Path(directory) / "output")

    def test_kind_bootstrap_mounts_the_managed_directory_on_each_node(self):
        config = "kind: Cluster\nnodes:\n  - role: control-plane\n    labels: {stage: dev}\n  - role: worker\n"
        with tempfile.TemporaryDirectory() as directory:
            profile = self.load('{"mirrors":{"docker.io":"https://registry.example"}}', directory)
            routes = Path(directory) / "mirror routes"
            render_directory(profile, routes, kind=True)
            self.assertEqual((routes / "docker.io/hosts.toml").read_text(),
                             '# Managed by OrbitJob kind registry mirrors.\nserver = "https://registry.example"\n')
            mount = f'  - extraMounts:\n      - hostPath: "{routes}"\n        containerPath: /etc/containerd/certs.d\n'
            self.assertEqual(kind_config(config, routes), "kind: Cluster\nnodes:\n" + mount +
                             "    role: control-plane\n    labels: {stage: dev}\n" + mount + "    role: worker\n")
            self.assertEqual(kind_config("kind: Cluster\n", routes), "kind: Cluster\nnodes:\n" + mount + "    role: control-plane\n")
            with self.assertRaisesRegex(ValueError, "already defines"):
                kind_config(kind_config(config, routes), routes)

    def test_kind_create_keeps_the_seed_directory_after_bootstrap(self):
        with tempfile.TemporaryDirectory() as directory:
            workspace = Path(directory)
            scripts = workspace / "scripts"
            scripts.mkdir()
            for filename in ("registry_mirrors.py", "registry-mirror-kind.sh"):
                shutil.copyfile(Path(__file__).with_name(filename), scripts / filename)
            self.load('{"mirrors":{"docker.io":"https://registry.example"},'
                      '"kindNodeImage":"kindest/node:reviewed"}', directory)
            kind = workspace / "kind"
            kind.write_text('''#!/usr/bin/env python3
import json
from pathlib import Path
import re
import sys

args = sys.argv[1:]
assert args[:4] == ["create", "cluster", "--name", "mirror-test"]
assert args[args.index("--image") + 1] == "registry.example/kindest/node:reviewed"
config = Path(args[args.index("--config") + 1]).read_text()
mount = Path(json.loads(re.search(r"hostPath: (.+)", config).group(1)))
route = mount / "docker.io/hosts.toml"
assert 'server = "https://registry.example"' in route.read_text()
print(route)
''')
            kind.chmod(0o700)
            env = os.environ | {"PATH": f"{workspace}:{os.environ['PATH']}",
                                "ORBITJOB_REGISTRY_MIRRORS": str(workspace / "profile.json")}
            result = subprocess.run(["bash", scripts / "registry-mirror-kind.sh", "create", "mirror-test", "--wait", "1m"],
                                    cwd=workspace, env=env, capture_output=True, text=True, check=True)
            route = Path(result.stdout.strip())
            self.assertIn(workspace / ".runtime/kind-registry-mirrors", route.parents)
            self.assertTrue(route.is_file())


if __name__ == "__main__":
    unittest.main()
