#!/usr/bin/env python3
"""Manage selected containerd registry routes on one self-managed node."""

import argparse
import base64
from contextlib import contextmanager
from dataclasses import dataclass, replace
import fcntl
import json
import os
from pathlib import Path
import stat
import sys
import uuid

from registry_mirrors import load_profile, mirror_endpoint, render_hosts_toml, valid_registry


HOSTS = "hosts.toml"
JOURNAL = ".orbitjob-registry-mirror.json"
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW


@dataclass(frozen=True)
class Snapshot:
    # A snapshot without data represents a directory without hosts.toml.
    data: bytes | None = None
    mode: int = 0
    uid: int = 0
    gid: int = 0

    def encode(self):
        if self.data is None:
            return {}
        return {"data": base64.b64encode(self.data).decode("ascii"),
                "mode": self.mode, "uid": self.uid, "gid": self.gid}

    @classmethod
    def decode(cls, value):
        if value is None:
            return None
        if value == {}:
            return cls()
        mode, uid, gid = (value[key] for key in ("mode", "uid", "gid"))
        if (any(type(item) is not int for item in (mode, uid, gid))
                or not 0 <= mode <= 0o7777 or not 0 <= uid < 2**32 - 1
                or not 0 <= gid < 2**32 - 1):
            raise ValueError("Invalid file metadata")
        return cls(base64.b64decode(value["data"], validate=True), mode, uid, gid)


@dataclass(frozen=True)
class Change:
    # None represents an absent registry directory.
    original: Snapshot | None
    before: Snapshot | None
    after: Snapshot | None
    endpoint: str | None

    def encode(self):
        return {"original": self.original.encode() if self.original else None,
                "before": self.before.encode() if self.before else None,
                "after": self.after.encode() if self.after else None,
                "endpoint": self.endpoint}


@contextmanager
def open_directory(path, parent=None, *, missing_ok=False):
    try:
        fd = os.open(path, DIR_FLAGS, dir_fd=parent)
    except FileNotFoundError:
        if not missing_ok:
            raise
        yield None
        return
    try:
        yield fd
    finally:
        os.close(fd)


def read_file(directory, name):
    try:
        info = os.stat(name, dir_fd=directory, follow_symlinks=False)
    except FileNotFoundError:
        return None
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise ValueError(f"{name} must be a regular file with one link")
    fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
    with os.fdopen(fd, "rb") as stream:
        if file_revision(os.fstat(fd)) != file_revision(info):
            raise ValueError(f"{name} changed while opening it")
        contents = stream.read()
        if file_revision(os.fstat(fd)) != file_revision(info):
            raise ValueError(f"{name} changed while reading it")
    return Snapshot(contents, stat.S_IMODE(info.st_mode), info.st_uid, info.st_gid)


def file_revision(info):
    return info.st_dev, info.st_ino, info.st_mode, info.st_nlink, info.st_ctime_ns, info.st_mtime_ns, info.st_size


def live_directory(root, registry, *, created=False):
    with open_directory(registry, root, missing_ok=True) as fd:
        if fd is None:
            return None
        if created and set(os.listdir(fd)) - {HOSTS}:
            raise ValueError(f"{registry} contains files added after OrbitJob created the directory")
        try:
            return read_file(fd, HOSTS) or Snapshot()
        except ValueError as error:
            raise ValueError(f"{registry}/{error}") from error


@contextmanager
def staging_directory(root):
    name = ".orbitjob-mirror-" + uuid.uuid4().hex
    os.mkdir(name, 0o700, dir_fd=root)
    try:
        with open_directory(name, root) as fd:
            yield fd
    finally:
        os.rmdir(name, dir_fd=root)


def write_file(directory, name, snapshot):
    fd = os.open(name, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600, dir_fd=directory)
    with os.fdopen(fd, "wb") as stream:
        stream.write(snapshot.data)
        stream.flush()
        info = os.fstat(fd)
        if (info.st_uid, info.st_gid) != (snapshot.uid, snapshot.gid):
            os.fchown(fd, snapshot.uid, snapshot.gid)
        os.fchmod(fd, snapshot.mode)
        info = os.fstat(fd)
        if (stat.S_IMODE(info.st_mode), info.st_uid, info.st_gid) != (snapshot.mode, snapshot.uid, snapshot.gid):
            raise ValueError(f"Could not preserve ownership and mode for {name}")
        os.fsync(fd)


def atomic_file(root, directory, name, snapshot):
    with staging_directory(root) as stage:
        try:
            write_file(stage, "data", snapshot)
            os.replace("data", name, src_dir_fd=stage, dst_dir_fd=directory)
            os.fsync(directory)
        finally:
            try:
                os.unlink("data", dir_fd=stage)
            except FileNotFoundError:
                pass


def install_directory(root, registry, before, after):
    if before is None:
        # Install the namespace and its route together so it always has a hosts.toml.
        with staging_directory(root) as stage:
            os.mkdir("registry", 0o755, dir_fd=stage)
            try:
                with open_directory("registry", stage) as fd:
                    write_file(fd, HOSTS, after)
                    os.fchmod(fd, 0o755)
                    os.fsync(fd)
                os.rename("registry", registry, src_dir_fd=stage, dst_dir_fd=root)
                os.fsync(root)
            finally:
                discard_directory(stage, "registry")
    elif after is None:
        # Retire the namespace atomically so containerd can use _default again.
        with staging_directory(root) as stage:
            os.rename(registry, "registry", src_dir_fd=root, dst_dir_fd=stage)
            try:
                os.fsync(root)
            finally:
                discard_directory(stage, "registry")
    else:
        with open_directory(registry, root) as fd:
            if after.data is None:
                os.unlink(HOSTS, dir_fd=fd)
                os.fsync(fd)
            else:
                atomic_file(root, fd, HOSTS, after)


def discard_directory(parent, name):
    with open_directory(name, parent, missing_ok=True) as fd:
        if fd is None:
            return
        try:
            os.unlink(HOSTS, dir_fd=fd)
        except FileNotFoundError:
            pass
    os.rmdir(name, dir_fd=parent)


def read_journal(root):
    file = read_file(root, JOURNAL)
    if file is None:
        return False, {}
    if file.mode != 0o600 or file.uid != os.geteuid():
        raise ValueError(f"{JOURNAL} must have mode 0600 and be owned by the caller")
    try:
        value = json.loads(file.data)
        if type(value["version"]) is not int or value["version"] != 1 or type(value["pending"]) is not bool:
            raise ValueError("Unsupported journal format")
        pending = value["pending"]
        changes = {}
        for registry, entry in value["registries"].items():
            if not valid_registry(registry):
                raise ValueError("Invalid registry name")
            original, before, after = (Snapshot.decode(entry[key]) for key in ("original", "before", "after"))
            endpoint = entry["endpoint"]
            if endpoint is None:
                if not pending or after != original:
                    raise ValueError("Invalid recovery target")
            elif after is None or after.data is None or endpoint != mirror_endpoint(endpoint):
                raise ValueError("Invalid mirror target")
            if not pending and before != after:
                raise ValueError("Invalid committed route")
            changes[registry] = Change(original, before, after, endpoint)
        return pending, changes
    except (AttributeError, KeyError, TypeError, ValueError) as error:
        raise ValueError(f"Invalid recovery journal {JOURNAL}") from error


def write_journal(root, pending, changes):
    if not changes:
        os.unlink(JOURNAL, dir_fd=root)
        os.fsync(root)
        return
    value = {"version": 1, "pending": pending,
             "registries": {registry: change.encode() for registry, change in changes.items()}}
    data = (json.dumps(value, sort_keys=True) + "\n").encode("utf-8")
    atomic_file(root, root, JOURNAL, Snapshot(data, 0o600, os.geteuid(), os.getegid()))


def inspect(root, changes):
    observed, problems = {}, {}
    for registry, entry in sorted(changes.items()):
        try:
            live = live_directory(root, registry, created=entry.original is None)
            if live not in (entry.before, entry.after):
                raise ValueError(f"{registry}/{HOSTS} changed outside OrbitJob")
            observed[registry] = live
        except (OSError, ValueError) as error:
            problems[registry] = error
    return observed, problems


def desired_config(original, endpoint):
    if endpoint is None:
        return original
    attributes = original if original and original.data is not None else Snapshot(
        mode=0o644, uid=os.geteuid(), gid=os.getegid())
    return replace(attributes, data=render_hosts_toml(endpoint).encode("utf-8"))


def reconcile(root, pending, existing, observed, profile):
    mirrors = profile or {}
    if pending and profile is not None:
        interrupted = {registry: change.endpoint for registry, change in existing.items() if change.endpoint}
        if interrupted != mirrors:
            raise ValueError("Interrupted transaction. Retry with the same profile or run rollback")

    changes = {}
    for registry in sorted(existing.keys() | mirrors.keys()):
        previous = existing.get(registry)
        before = observed[registry] if previous else live_directory(root, registry)
        original = previous.original if previous else before
        endpoint = mirrors.get(registry)
        changes[registry] = Change(original, before, desired_config(original, endpoint), endpoint)
    committed = {registry: replace(change, before=change.after) for registry, change in changes.items()
                 if change.endpoint is not None}
    if not pending and committed == existing and all(change.before == change.after for change in changes.values()):
        return False

    # Persist both acceptable on-disk versions before adding, replacing, or removing any route.
    write_journal(root, True, changes)
    for registry, change in changes.items():
        if change.before != change.after:
            current = live_directory(root, registry, created=change.original is None)
            if current != change.before:
                raise ValueError(f"{registry}/{HOSTS} changed during the transaction")
            install_directory(root, registry, change.before, change.after)
    write_journal(root, False, committed)
    return True


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name, help_text in [("apply", "Apply a mirror profile, replacing any prior managed profile"),
                            ("status", "Show managed routes and detect configuration drift"),
                            ("rollback", "Restore the configuration from before the first apply")]:
        command = commands.add_parser(name, help=help_text)
        command.add_argument("--hosts-dir", type=Path, required=True,
                             help="Existing certs.d directory already active in containerd's CRI registry config_path")
        if name == "apply":
            command.add_argument("--profile", type=Path, required=True, help="Path to the registry mirror profile")
    args = parser.parse_args(argv)

    try:
        mirrors = load_profile(args.profile).mirrors if args.command == "apply" else None
        with open_directory(args.hosts_dir) as root:
            lock = fcntl.LOCK_SH if args.command == "status" else fcntl.LOCK_EX
            try:
                fcntl.flock(root, lock | fcntl.LOCK_NB)
            except BlockingIOError as error:
                raise ValueError("Another registry-mirror command is operating on this directory") from error
            pending, existing = read_journal(root)
            observed, problems = inspect(root, existing)
            if args.command == "status":
                if pending:
                    print("Interrupted transaction. Run rollback or retry the original apply if applicable.")
                if not existing:
                    print("No routes managed by OrbitJob.")
                for registry, change in sorted(existing.items()):
                    if registry in problems:
                        print(f"{registry}: drift ({problems[registry]})")
                    elif pending:
                        print(f"{registry}: pending")
                    else:
                        print(f"{registry}: managed ({change.endpoint})")
                return int(pending or bool(problems))
            if problems:
                raise ValueError("\n".join(str(error) for error in problems.values()))
            changed = reconcile(root, pending, existing, observed, mirrors)
            if changed:
                print("Mirror profile applied." if args.command == "apply" else "Previous registry configuration restored.")
            else:
                print("Mirror profile already applied." if args.command == "apply" else "No routes managed by OrbitJob.")
    except (OSError, ValueError) as error:
        print(f"{parser.prog}: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print(f"{parser.prog}: Interrupted. Run status to inspect this directory.", file=sys.stderr)
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())
