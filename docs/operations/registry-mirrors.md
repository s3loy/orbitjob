# Select registry mirrors

A registry mirror profile maps upstream registries to HTTPS endpoints that serve
the same repository paths. Supply the profile when upstream image pulls fail or
when nodes use an internal registry mirror. The profile keeps image references
in Kubernetes unchanged. Use a mirror that presents the original digest for
digest-pinned images.

Use the [rendered image inventory](../setup/installation.md#verify-image-access)
to select the upstream hosts that need routes on an installed cluster. The
collector's upstream is independent of the OrbitJob component registry.

## Before you begin

- Use Bash and Python 3.10 or later from the selected source checkout. Profile
  creation also needs write access to your configuration directory.
- Obtain an HTTPS mirror that serves the required repository paths and digests.
  Check its access policy and the node credentials before changing runtime routes.
- For a development installation, prepare the local Docker, kind and Helm tools.
  For self-managed nodes, obtain administration access to the active containerd
  hosts directory. Coordinate changes with any tool that manages that directory.

## Create a profile

From the source checkout, run this block in an interactive terminal. It asks for
one upstream registry and its mirror. It saves the validated profile in the
OrbitJob directory under the user's configuration directory and preserves an
existing profile.

After success, the terminal prints the saved profile path. Keep that file for
the development or node procedure below.

```bash
(
  set -eu
  umask 077
  profile_dir="${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob"
  profile="$profile_dir/image-sources.json"
  if [ -e "$profile" ] || [ -L "$profile" ]; then
    printf 'Profile already exists at %s. Edit that file to change its mirrors.\n' "$profile" >&2
    exit 1
  fi

  printf 'Upstream registry [docker.io]: ' >/dev/tty
  IFS= read -r registry </dev/tty
  printf 'Mirror HTTPS origin without credentials: ' >/dev/tty
  IFS= read -r mirror </dev/tty
  printf 'Image for a new kind cluster (Enter to omit): ' >/dev/tty
  IFS= read -r node_image </dev/tty

  mkdir -p "$profile_dir"
  draft=$(mktemp "$profile_dir/.image-sources.XXXXXXXX")
  trap 'rm -f "$draft"' EXIT
  python3 - "${registry:-docker.io}" "$mirror" "$node_image" >"$draft" <<'PY'
import json
import sys

registry, mirror, node_image = sys.argv[1:]
profile = {"mirrors": {registry: mirror}}
if node_image:
    profile["kindNodeImage"] = node_image
print(json.dumps(profile, indent=2))
PY
  python3 scripts/registry_mirrors.py --profile "$draft" node-image >/dev/null
  python3 -c 'import os, sys; os.link(sys.argv[1], sys.argv[2])' "$draft" "$profile"
  printf 'Saved registry mirror profile at %s\n' "$profile"
)
```

Edit the saved JSON file to add a separate entry in the `mirrors` object for
each upstream registry you intend to route. Use lowercase upstream registry
names without ports as keys. Use a fully qualified mirror hostname or include a
port in the HTTPS origin. Use existing registry and node authentication for
access. A Docker Hub mirror covers `docker.io` entries, including short names
such as `busybox`. Unmapped registries continue to use their existing pull paths.

`kindNodeImage` selects the image for a new kind cluster. When mirroring Docker
Hub for a new cluster, supply the node image recommended by the installed kind
release. Use its digest when known. You can omit this setting for production
nodes.

## Start or verify a development installation

Check the [local development prerequisites](../local-deployment.md#prerequisites).
Run the quickstart from the source checkout for a new disposable installation.
For a retained installation, follow the [upgrade procedure](upgrading.md)
before changing the chart or starting writers. To use a profile stored
elsewhere, set `ORBITJOB_REGISTRY_MIRRORS` to its file before running the block.

```bash
(
  set -eu
  profile="${ORBITJOB_REGISTRY_MIRRORS:-${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob/image-sources.json}"
  python3 scripts/registry_mirrors.py --profile "$profile" node-image >/dev/null
  ORBITJOB_REGISTRY_MIRRORS="$profile" bash scripts/quickstart.sh
)
```

The profile routes the Go and Node build images and Dockerfile frontend when
their registry is mapped. PostgreSQL and the collector are pulled through the
selected kind node's registry configuration when their registries are mapped.
For a new kind cluster, OrbitJob mounts a directory under
`.runtime/kind-registry-mirrors/` in each node so CRI can read the profile during
bootstrap. Keep that directory available for the lifetime of the cluster.
After deleting the cluster, its corresponding mount directory can be removed.
On a retained development cluster, its containerd must already read the
supported registry configuration directory.

### Remove development mirror routes

Run this block to remove routes previously configured by OrbitJob from an
existing development cluster.

```bash
(
  set -eu
  reset_profile=$(mktemp)
  trap 'rm -f "$reset_profile"' EXIT
  printf '%s\n' '{"mirrors":{}}' >"$reset_profile"
  ORBITJOB_REGISTRY_MIRRORS="$reset_profile" bash scripts/registry-mirror-kind.sh apply orbitjob-dev
)
```

### Verify an isolated installation

For installed Console verification, use the fixed acceptance cluster with a private
kubeconfig. The block stops if the kubeconfig already exists. Use the same
terminal for the remaining verification steps.

```bash
export ORBITJOB_REGISTRY_MIRRORS="${ORBITJOB_REGISTRY_MIRRORS:-${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob/image-sources.json}"
export KUBECONFIG="$PWD/.runtime/console-kind/kubeconfig"
(
  set -eu
  umask 077
  python3 scripts/registry_mirrors.py --profile "$ORBITJOB_REGISTRY_MIRRORS" node-image >/dev/null
  if [ -e "$KUBECONFIG" ] || [ -L "$KUBECONFIG" ]; then
    printf 'Kubeconfig already exists at %s. Inspect the existing verification cluster first.\n' "$KUBECONFIG" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$KUBECONFIG")"
  bash scripts/registry-mirror-kind.sh create orbitjob-console-e2e \
    --kubeconfig "$KUBECONFIG" --wait 5m
  KIND_CLUSTER_NAME=orbitjob-console-e2e make kind-verify TAG=dev
)
```

Continue with fixture authorization and the installed Console procedure in the
[isolated installation guide](../local-deployment.md#isolated-installation-and-console-checks).
The image profile covers OCI pulls. Go, npm and operating system package
downloads use their own sources.

## Switch self-managed containerd nodes

Run the node tool with Python 3.10 or later and permission to write the
effective containerd hosts directory. Inspect the node's effective CRI
configuration to identify the directory containerd reads. Prepared or externally
managed node images may require changes through their node provisioning system
to activate it.

Start with one node. From the reviewed source checkout, enter the active hosts
directory when prompted. The block uses the saved profile or the file selected
by `ORBITJOB_REGISTRY_MIRRORS`.

```bash
(
  set -eu
  profile="${ORBITJOB_REGISTRY_MIRRORS:-${XDG_CONFIG_HOME:-$HOME/.config}/orbitjob/image-sources.json}"
  python3 scripts/registry_mirrors.py --profile "$profile" node-image >/dev/null
  printf 'Active absolute containerd hosts directory: ' >/dev/tty
  IFS= read -r hosts_dir </dev/tty
  if [ "${hosts_dir#/}" = "$hosts_dir" ] || [ ! -d "$hosts_dir" ]; then
    printf 'Enter an existing absolute containerd hosts directory.\n' >&2
    exit 1
  fi
  sudo python3 scripts/registry-mirror-node.py apply \
    --hosts-dir "$hosts_dir" --profile "$profile"
  sudo python3 scripts/registry-mirror-node.py status --hosts-dir "$hosts_dir"
)
```

## Check local images before an offline change

Use this check when the change relies on images already in the nodes' local
stores. Start with the reviewed candidate manifest and the intended cluster.
List the Linux nodes and their taints using the installation's context. Review
placement for the rendered Deployments, StatefulSets, hook Jobs and DaemonSets.
Include every node that can run each relevant Pod, including control-plane
nodes for DaemonSets that tolerate their taints. Use per-image placement if
components have different selectors, affinity, tolerations or storage topology.

```bash
kubectl --context "${KUBE_CONTEXT:?Select the target context first}" get nodes \
  -o 'custom-columns=NAME:.metadata.name,OS:.status.nodeInfo.operatingSystem,ARCH:.status.nodeInfo.architecture,UNSCHEDULABLE:.spec.unschedulable,TAINTS:.spec.taints[*].key'
awk '$1 == "image:" { sub(/^"/, "", $2); sub(/"$/, "", $2); print $2 }' \
  "${RENDERED_MANIFEST:?Render the candidate first}" | LC_ALL=C sort -u
```

For each eligible node, save its required references from the renderer in a
text file, one full repository reference per line. Preserve the complete tag,
digest and registry prefix as rendered. Use the same list on multiple nodes
only if the same image set can run on each. Record the result for every
eligible node and image pair. In particular, check hooks and replicas that may
land on other nodes once the maintenance window begins.

In a node shell, set `NODE_NAME` to its Kubernetes node name. Set
`IMAGE_REFS_FILE` to the reference list on the machine running the command.
The command assumes `crictl` can access that node's active CRI endpoint. From a
kind host, set `KIND_NODE_CONTAINER` to the corresponding node container name
and run the same block with Docker. Use the node's own runtime endpoint in
either mode.

```bash
(
  set -euo pipefail
  : "${NODE_NAME:?Select an eligible node first}" "${IMAGE_REFS_FILE:?Prepare the node image list first}"
  cri=(sudo crictl)
  if [[ -n ${KIND_NODE_CONTAINER:-} ]]; then
    [[ $KIND_NODE_CONTAINER == "$NODE_NAME" ]] || {
      printf '%s\n' 'Use the kind container name reported as the target Kubernetes node.' >&2
      exit 2
    }
    cri=(docker exec "$KIND_NODE_CONTAINER" crictl)
  fi
  errors=$(mktemp)
  trap 'rm -- "$errors"' EXIT
  checked=0 missing=0 unverified=0
  while IFS= read -r image || [[ -n $image ]]; do
    [[ -n $image ]] || continue
    checked=$((checked + 1))
    state=unverified
    if [[ $image =~ ^[[:alnum:]][^[:space:]@]*/[^[:space:]@]+(@sha256:[a-f0-9]{64})?$ ]]; then
      if result=$("${cri[@]}" inspecti --output json -- "$image" 2>"$errors"); then
        if printf '%s\n' "$result" | python3 -c '
import json
import sys

def repository_digest(reference):
    repository, separator, digest = reference.partition("@")
    if ":" in repository.rsplit("/", 1)[-1]:
        repository = repository.rsplit(":", 1)[0]
    return repository + separator + digest

expected = sys.argv[1]
try:
    status = json.load(sys.stdin)["status"]
    if "@" in expected:
        matches = any(repository_digest(ref) == repository_digest(expected)
                      for ref in status.get("repoDigests", []))
    else:
        matches = expected in status.get("repoTags", [])
except (ValueError, KeyError, TypeError, AttributeError):
    matches = False
raise SystemExit(0 if matches else 1)
' "$image"; then
          state=cached
        fi
      elif grep -Fq 'rpc error: code = NotFound' "$errors" ||
        { grep -Fq 'no such image ' "$errors" && grep -Fq -- "$image" "$errors"; }; then
        state=missing
      fi
    fi
    printf '%s\t%s\t%s\n' "$NODE_NAME" "$state" "$image"
    case $state in
      missing) missing=1 ;;
      unverified) unverified=1 ;;
    esac
  done < "$IMAGE_REFS_FILE"
  if (( checked == 0 || unverified )); then exit 2; fi
  if (( missing )); then exit 1; fi
)
```

`cached` requires the exact requested reference to resolve through the node's
CRI. For a digest reference, the returned digest must belong to the same
repository. `missing` records an explicit CRI cache miss. `unverified` means
the command could not establish the cache state. Check node access, the CRI
endpoint and the rendered reference before using that result. Exit `0` means
all requested references resolved on that node, exit `1` signals one or more
misses, and exit `2` signals incomplete evidence.

Resolve misses on every eligible node before an offline change. This proves
local reference resolution only. Check registry delivery using a fresh pull
and validate actual container startup separately. `IfNotPresent` can attempt
a pull after a cache miss, `Always` requires registry access, and `Never`
requires a locally resolvable image. Review the rendered pull policy alongside
each cache result.

## Verify a pull from an eligible node

Use a canary node with the platform, runtime, registry routes and credentials
that the installation will use. Enter the full approved repository reference
with its expected manifest digest. Use the upstream repository in the node
mirror case. For an explicitly named internal repository, use that repository.
Correlate the pull with a request for the same repository and digest in the
approved registry's logs.

```bash
(
  set -euo pipefail
  printf 'Approved image reference with its SHA-256 digest: ' >/dev/tty
  IFS= read -r image </dev/tty
  if ! printf '%s\n' "$image" | grep -Eq '^[^[:space:]@]+@sha256:[a-f0-9]{64}$'; then
    printf 'Enter a complete image reference ending in a SHA-256 digest.\n' >&2
    exit 1
  fi
  errors=$(mktemp)
  trap 'rm -- "$errors"' EXIT
  if sudo crictl inspecti "$image" >/dev/null 2>"$errors"; then
    printf '%s\n' 'This reference already resolves in the local image store. Use an uncached canary.' >&2
    exit 1
  elif ! grep -Fq 'rpc error: code = NotFound' "$errors" &&
    ! { grep -Fq 'no such image ' "$errors" && grep -Fq -- "$image" "$errors"; }; then
    printf '%s\n' 'The local cache state is unverified. Check node access and the CRI endpoint before pulling.' >&2
    exit 1
  fi
  sudo crictl pull "$image"
  sudo crictl inspecti --output json "$image" | python3 -c '
import json
import sys

def repository_digest(reference):
    repository, separator, digest = reference.partition("@")
    if ":" in repository.rsplit("/", 1)[-1]:
        repository = repository.rsplit(":", 1)[0]
    return repository + separator + digest

expected = repository_digest(sys.argv[1])
matches = [ref for ref in json.load(sys.stdin)["status"].get("repoDigests", [])
           if repository_digest(ref) == expected]
if not matches:
    raise SystemExit("CRI did not report the expected repository digest.")
print("\n".join(matches))
' "$image"
)
```

The returned digest must belong to the requested repository. A matching digest
reported only under another repository does not confirm this pull reference.
The initial inspection must report an explicit cache miss. A connection or
permission error cannot establish that the canary is uncached.

## Roll out or restore node routes

After validating the canary node, run the same apply command on the remaining
selected nodes through the cluster's node management tooling. Use the same
account for apply, status and rollback. If another tool owns the effective
registry configuration, coordinate its settings before rollout.

Restore the original per-registry configuration on a node with the rollback
command. The tool restores the saved file contents, owner, group and mode.

```bash
(
  set -eu
  printf 'Active absolute containerd hosts directory: ' >/dev/tty
  IFS= read -r hosts_dir </dev/tty
  if [ "${hosts_dir#/}" = "$hosts_dir" ] || [ ! -d "$hosts_dir" ]; then
    printf 'Enter an existing absolute containerd hosts directory.\n' >&2
    exit 1
  fi
  sudo python3 scripts/registry-mirror-node.py rollback --hosts-dir "$hosts_dir"
)
```

The Admin API resolves image tags separately from node image pulls. A node
mirror does not configure registry access for Admin. An approved digest-pinned
image avoids tag resolution when saving a checked definition; the registry
must still be approved. The current chart has no values for extending Admin's
registry policy. Plan a maintained deployment customization if your registry
requires one. See
[workload resources](../reference/workload-resources.md) for the image contract.
