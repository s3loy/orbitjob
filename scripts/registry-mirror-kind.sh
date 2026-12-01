#!/usr/bin/env bash
# Route opt-in local Docker pulls and kind CRI pulls through the same profile.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
postgres_image=docker.io/library/postgres:17-alpine

die() { printf 'registry mirrors: %s\n' "$*" >&2; exit 1; }
profile() { python3 "$root/scripts/registry_mirrors.py" "$@"; }

build() {
  if [[ -n ${ORBITJOB_REGISTRY_MIRRORS:-} ]]; then
    local name upstream mirror
    for name in BUILDKIT_SYNTAX ORBITJOB_GO_IMAGE ORBITJOB_NODE_IMAGE; do
      if [[ $name == BUILDKIT_SYNTAX ]]; then
        upstream=$(sed -n 's/^# syntax=//p' "$root/Dockerfile")
      else
        upstream=$(sed -n "s/^ARG ${name}=//p" "$root/Dockerfile")
      fi
      mirror=$(profile reference "$upstream")
      if [[ $mirror != "$upstream" ]]; then
        set -- --build-arg "$name=$mirror" "$@"
      fi
    done
  fi
  exec docker build "$@"
}

create_cluster() (
  local cluster=$1 node_image hub_reference config='' work seed='' initialized=false seed_store
  shift
  if [[ ${1:-} == --config ]]; then
    config=$2
    shift 2
  fi
  node_image=$(profile node-image)
  hub_reference=$(profile reference docker.io/kindest/node)
  if [[ -z $node_image && $hub_reference != docker.io/kindest/node ]]; then
    die 'kindNodeImage is required to create a new kind cluster with a docker.io mirror'
  fi
  if [[ -n $node_image ]]; then
    set -- --image "$node_image" "$@"
  fi
  work=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-kind-mirrors.XXXXXX")
  trap 'rm -rf "$work"; if [[ $initialized == false && -n $seed ]]; then rm -rf "$seed"; fi' EXIT
  profile render "$work/hosts" --kind
  if compgen -G "$work/hosts/*" >/dev/null; then
    # Docker reuses the source path when a node restarts. Keep this directory
    # with the development cluster instead of putting it in a temporary mount.
    [[ $cluster =~ ^[a-z0-9][a-z0-9-]*$ ]] || die 'a DNS-label kind cluster name is required'
    seed_store="$root/.runtime/kind-registry-mirrors"
    mkdir -p "$seed_store"
    seed=$(mktemp -d "$seed_store/$cluster.XXXXXXXX")
    cp -R "$work/hosts/." "$seed/"
    if [[ -n $config ]]; then
      profile kind-config "$seed" --config "$config" >"$work/config.yaml"
    else
      profile kind-config "$seed" >"$work/config.yaml"
    fi
    cat >>"$work/config.yaml" <<'YAML'

containerdConfigPatches:
  - |-
    version = 2
    [plugins."io.containerd.grpc.v1.cri".registry]
      config_path = "/etc/containerd/certs.d"
  - |-
    version = 3
    [plugins."io.containerd.cri.v1.images".registry]
      config_path = "/etc/containerd/certs.d"
  - |-
    version = 4
    [plugins."io.containerd.cri.v1.images".registry]
      config_path = "/etc/containerd/certs.d"
YAML
    config="$work/config.yaml"
  fi
  if [[ -n $config ]]; then
    set -- --config "$config" "$@"
  fi
  # A failed or interrupted kind invocation may retain node containers. They
  # still need the bind source, so leave it for the cluster owner to remove.
  initialized=true
  kind create cluster --name "$cluster" "$@"
)

select_nodes() {
  local cluster=$1 names node inspection id owner role
  names=$(kind get nodes --name "$cluster")
  node_ids=()
  while IFS= read -r node; do
    [[ -n $node ]] || continue
    inspection=$(docker inspect --type container -f \
      '{{.Id}} {{index .Config.Labels "io.x-k8s.kind.cluster"}} {{index .Config.Labels "io.x-k8s.kind.role"}}' "$node")
    read -r id owner role <<<"$inspection"
    [[ $id =~ ^[a-f0-9]{64}$ && $owner == "$cluster" ]] || die "cannot verify kind cluster ownership of $node"
    case "$role" in
      control-plane|worker) node_ids+=("$id") ;;
      external-load-balancer) ;;
      *) die "unexpected kind node role for $node" ;;
    esac
  done <<<"$names"
  # Bash 3.2 treats an empty array as unset under nounset.
  [[ -n ${node_ids[0]:-} ]] || die "kind cluster $cluster has no Kubernetes nodes"
}

apply_mirrors() {
  local cluster=$1 work directory node action node_script
  local kind_marker='# Managed by OrbitJob kind registry mirrors.'
  select_nodes "$cluster"
  work=$(mktemp -d "${TMPDIR:-/tmp}/orbitjob-kind-hosts.XXXXXX")
  # Keep cleanup scoped to this function, which leaves node_ids for CRI pulls.
  (
    trap 'rm -rf "$work"' EXIT
    profile render "$work" --kind
    set --
    for directory in "$work"/*/; do
      [[ -d $directory ]] || continue
      set -- "$@" "$(basename "$directory")=$(cat "$directory/hosts.toml")"
    done
    node_script=$(cat <<'SH'
set -eu
action=$1
managed=$2
shift 2
base=/etc/containerd/certs.d
fail() { printf 'registry mirrors on %s: %s\n' "$(hostname)" "$*" >&2; exit 1; }
owned() {
  [ ! -L "$1" ] && [ -f "$1" ] && [ "$(head -n 1 "$1")" = "$managed" ]
}
exists() { [ -e "$1" ] || [ -L "$1" ]; }

# Reject redirects and conflicts before changing any node. The second pass
# repeats the filesystem checks under the node-local lock before writing.
check_base() {
  [ ! -L /etc/containerd ] && [ ! -L "$base" ] || fail "refusing a symlink at $base or its parent"
  ! exists "$base" || [ -d "$base" ] || fail "$base is not a directory"
}
check_entry() {
  entry="$base/$1"
  [ ! -L "$entry" ] || fail "refusing symlink $entry"
  if exists "$entry/hosts.toml"; then
    owned "$entry/hosts.toml" || fail "refusing to replace unmanaged $entry/hosts.toml"
  elif exists "$entry"; then
    [ -d "$entry" ] && [ -z "$(ls -A "$entry")" ] || fail "refusing to replace unmanaged $entry"
  fi
}
check_base
if [ "$action" = check ]; then
  if [ "$#" -gt 0 ]; then
    # The current kind node's default is a search list in containerd's
    # local pull implementation. Its transfer service needs a single path.
    config=$(containerd config dump 2>/dev/null) || fail 'cannot read containerd configuration'
    if ! printf '%s\n' "$config" | tr -d "\"'" | awk -v base="$base" '
      /^[[:space:]]*\[/ { table=$0; gsub(/[[:space:]]/, "", table) }
      table == "[plugins.io.containerd.cri.v1.images]" {
        images=1
        if ($1 == "use_local_image_pull" && $3 == "true") local_pull=1
        if ($1 == "discard_unpacked_layers" && $3 == "true") local_pull=1
      }
      $1 == "config_path" && table == "[plugins.io.containerd.cri.v1.images.registry]" {
        image_path=$3; image_registry=1
      }
      $1 == "config_path" && table == "[plugins.io.containerd.grpc.v1.cri.registry]" { cri_path=$3 }
      /\[plugins\.io\.containerd\.cri\.v1\.images\.registry\.mirrors\./ { legacy_mirrors=1 }
      END {
        path = images ? image_path : cri_path
        compatible = (path == base || (images && image_registry && local_pull && !legacy_mirrors &&
          (path == "" || index(path, base ":") == 1)))
        exit !compatible
      }
    '; then
      fail "containerd must already use $base for CRI registry configuration; use a separately configured kind cluster"
    fi
  fi
  for mapping do check_entry "${mapping%%=*}"; done
  exit 0
fi

umask 022
if [ "$#" -gt 0 ]; then mkdir -p "$base"; fi
[ -d "$base" ] || exit 0
exec 9<"$base"
flock -x 9
check_base
for mapping do check_entry "${mapping%%=*}"; done
for mapping do
  entry="$base/${mapping%%=*}"
  mkdir -p "$entry"
  printf '%s\n' "${mapping#*=}" | (
    temporary=$(mktemp "$entry/.orbitjob-hosts.XXXXXX")
    trap 'rm -f "$temporary"' EXIT
    cat >"$temporary"
    chmod 644 "$temporary"
    mv -fT "$temporary" "$entry/hosts.toml"
  )
done

# A profile replaces OrbitJob's previous registry mappings. Only remove
# files bearing our ownership marker, and keep all unrelated registry data.
for entry in "$base"/*; do
  [ ! -L "$entry" ] || continue
  owned "$entry/hosts.toml" || continue
  registry=${entry##*/}
  for mapping do
    [ "${mapping%%=*}" != "$registry" ] || continue 2
  done
  rm "$entry/hosts.toml"
  rmdir "$entry" 2>/dev/null || true
done
SH
)
    for action in check apply; do
      for node in "${node_ids[@]}"; do
        docker exec "$node" sh -c "$node_script" -- "$action" "$kind_marker" "$@"
      done
    done
  )
}

pull() {
  local cluster=$1 image=$2 reference=$2 field=repoTags node metadata
  apply_mirrors "$cluster"
  if [[ $image == *@sha256:* ]]; then
    reference="${image%@*}"
    [[ ${reference##*/} != *:* ]] || reference=${reference%:*}
    reference+="@${image##*@}"
    field=repoDigests
  fi
  for node in "${node_ids[@]}"; do
    docker exec "$node" crictl pull "$reference"
    metadata=$(docker exec "$node" crictl inspecti "$reference")
    python3 -c 'import json, sys; sys.exit(sys.argv[2] not in json.load(sys.stdin)["status"].get(sys.argv[1], []))' \
      "$field" "$reference" <<<"$metadata" || die "kind node ${node:0:12} did not report the expected CRI image $reference"
  done
}

command=${1:-}
[[ -n $command ]] || die 'expected build, create, apply, pull, or preload-postgres'
shift
if [[ $command == build ]]; then build "$@"; fi
if [[ -z ${ORBITJOB_REGISTRY_MIRRORS:-} ]]; then
  [[ $command != apply ]] || exit 0
  die "ORBITJOB_REGISTRY_MIRRORS is required for $command"
fi
case "$command" in
  create) create_cluster "$@" ;;
  apply) apply_mirrors "$@" ;;
  pull) pull "$@" ;;
  preload-postgres)
    mirror=$(profile reference "$postgres_image")
    if [[ $mirror != "$postgres_image" ]]; then pull "$1" "$postgres_image"; fi
    ;;
  *) die 'expected build, create, apply, pull, or preload-postgres' ;;
esac
