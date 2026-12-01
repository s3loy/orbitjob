#!/usr/bin/env python3
"""Read a registry mirror profile and render per-registry containerd routing."""

from __future__ import annotations

import argparse
from dataclasses import dataclass
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit


PROFILE_ENV = "ORBITJOB_REGISTRY_MIRRORS"
DOCKER_HUB = "docker.io"
DOCKER_HUB_ALIASES = {DOCKER_HUB, "index.docker.io", "registry-1.docker.io"}
DNS_LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
DNS_NAME = re.compile(rf"{DNS_LABEL}(?:\.{DNS_LABEL})*")
IMAGE_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9./_:@-]*")
MANAGED_COMMENT = "# Managed by OrbitJob registry mirrors."
KIND_MANAGED_COMMENT = "# Managed by OrbitJob kind registry mirrors."


@dataclass(frozen=True)
class Profile:
    mirrors: dict[str, str]
    kind_node_image: str | None = None


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Registry mirror profile contains a duplicate key")
        result[key] = value
    return result


def valid_registry(host):
    return len(host) <= 253 and DNS_NAME.fullmatch(host) is not None


def mirror_endpoint(value):
    if not isinstance(value, str) or any(char.isspace() for char in value):
        raise ValueError("Mirror endpoints must be HTTPS origins")
    try:
        endpoint = urlsplit(value)
        port = endpoint.port
    except ValueError:
        raise ValueError("Mirror endpoints must use a valid HTTPS host and optional port") from None
    host = endpoint.hostname
    if (endpoint.scheme != "https" or not host or not valid_registry(host)
            or endpoint.username is not None or endpoint.password is not None
            or endpoint.path not in ("", "/") or "?" in value or "#" in value
            or (port is not None and port == 0)):
        raise ValueError("Mirror endpoints must be HTTPS origins with no path or credentials")
    if "." not in host and host != "localhost" and port is None:
        raise ValueError("Use a fully qualified mirror hostname or specify its port")
    return "https://" + (host if port is None else f"{host}:{port}")


def split_image(image):
    if not isinstance(image, str) or not IMAGE_NAME.fullmatch(image) or "//" in image or image.endswith("/"):
        raise ValueError("Invalid container image reference")
    first, separator, rest = image.partition("/")
    if separator and ("." in first or ":" in first or first == "localhost"):
        registry, repository = first.lower(), rest
    else:
        registry, repository = DOCKER_HUB, image
    if registry in DOCKER_HUB_ALIASES:
        registry = DOCKER_HUB
        if "/" not in repository:
            repository = "library/" + repository
    return registry, repository


def image_registry(image):
    return split_image(image)[0]


def load_profile(path):
    try:
        document = json.loads(Path(path).read_text(), object_pairs_hook=unique_keys)
    except json.JSONDecodeError as error:
        raise ValueError(f"Invalid registry mirror profile JSON at line {error.lineno}") from None
    if not isinstance(document, dict) or document.keys() - {"mirrors", "kindNodeImage"}:
        raise ValueError("Registry mirror profile must contain only mirrors and optional kindNodeImage")
    mirrors = document.get("mirrors")
    if not isinstance(mirrors, dict):
        raise ValueError("Registry mirror profile must contain a mirrors object")
    for registry in mirrors:
        if (not valid_registry(registry) or ("." not in registry and registry != "localhost")
                or registry in DOCKER_HUB_ALIASES - {DOCKER_HUB}):
            raise ValueError("Use canonical registry hostnames without ports in mirrors")
    node_image = document.get("kindNodeImage")
    if node_image is not None:
        split_image(node_image)
    return Profile({registry: mirror_endpoint(endpoint) for registry, endpoint in mirrors.items()}, node_image)


def fetch_reference(profile, image):
    registry, repository = split_image(image)
    if registry in profile.mirrors:
        return urlsplit(profile.mirrors[registry]).netloc + "/" + repository
    return image


def render_hosts_toml(endpoint):
    return MANAGED_COMMENT + "\nserver = " + json.dumps(mirror_endpoint(endpoint)) + "\n"


def render_directory(profile, directory, *, kind=False):
    directory.mkdir(parents=True, exist_ok=True)
    if any(directory.iterdir()):
        raise ValueError("Render the registry mirrors into an empty directory")
    for registry, endpoint in profile.mirrors.items():
        host_dir = directory / registry
        host_dir.mkdir()
        rendered = render_hosts_toml(endpoint)
        if kind:
            rendered = rendered.replace(MANAGED_COMMENT, KIND_MANAGED_COMMENT, 1)
        (host_dir / "hosts.toml").write_text(rendered)


def kind_config(config, hosts):
    """Add a kind registry directory bind mount before kubeadm starts."""
    lines = config.splitlines()
    if any(re.match(r"\s*(?:-\s*)?(extraMounts|containerdConfigPatches):", line) for line in lines):
        raise ValueError("The kind config already defines extraMounts or containerdConfigPatches")
    if not any(re.match(r"^nodes:", line) for line in lines):
        lines.extend(["nodes:", "  - role: control-plane"])
    output = []
    in_nodes = False
    count = 0
    for line in lines:
        if re.match(r"^[^\s#]", line):
            in_nodes = line.strip() == "nodes:"
        if in_nodes and re.match(r"^  -\s", line):
            if not re.match(r"^  - role:\s+(control-plane|worker)\s*(?:#.*)?$", line):
                raise ValueError("List each kind node under nodes with a role as its first field")
            output.extend([
                "  - extraMounts:",
                "      - hostPath: " + json.dumps(str(hosts)),
                "        containerPath: /etc/containerd/certs.d",
                "    " + line[4:],
            ])
            count += 1
        else:
            output.append(line)
    if count == 0:
        raise ValueError("The kind config has no supported node entries")
    return "\n".join(output) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", default=os.environ.get(PROFILE_ENV), help=f"JSON profile (defaults to ${PROFILE_ENV})")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("reference", help="print the download reference for a host Docker pull").add_argument("image")
    commands.add_parser("node-image", help="print the selected kind bootstrap image when configured")
    render = commands.add_parser("render", help="write containerd hosts.toml files into an empty directory")
    render.add_argument("directory", type=Path)
    render.add_argument("--kind", action="store_true", help="mark directories managed by the kind helper")
    config = commands.add_parser("kind-config", help="mount a prepared directory in each kind node")
    config.add_argument("hosts", type=Path)
    config.add_argument("--config", type=Path)
    args = parser.parse_args()
    try:
        profile = load_profile(args.profile) if args.profile else Profile({})
        if args.command == "reference":
            print(fetch_reference(profile, args.image))
        elif args.command == "node-image":
            if profile.kind_node_image:
                print(fetch_reference(profile, profile.kind_node_image))
        elif args.command == "render":
            render_directory(profile, args.directory, kind=args.kind)
        else:
            original = args.config.read_text() if args.config else "kind: Cluster\napiVersion: kind.x-k8s.io/v1alpha4\n"
            sys.stdout.write(kind_config(original, args.hosts))
    except (OSError, ValueError) as error:
        print(f"registry mirrors: {error}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
