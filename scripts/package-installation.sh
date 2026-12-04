#!/usr/bin/env bash

# Package the installation tools for the same checkout that built the images.
set -euo pipefail

if (( $# < 4 || $# > 5 )) || { (( $# == 5 )) && [[ $5 != --host-only ]]; }; then
    printf 'Usage: %s VERSION IMAGE_REGISTRY DIGEST_DIRECTORY OUTPUT_DIRECTORY [--host-only]\n' "$0" >&2
    exit 2
fi

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
version=$1
registry=$2
receipts=$(cd -- "$3" && pwd)
bash "$root/scripts/validate-release-version.sh" "$version"
if [[ ! $registry =~ ^[a-z0-9.-]+(:[0-9]+)?(/[a-z0-9._-]+)+$ ]]; then
    printf 'Invalid image registry prefix: %s\n' "$registry" >&2
    exit 1
fi

# Record the selected source before creating any packaging output.
revision=$(git -C "$root" rev-parse HEAD)
source_state=clean
if [[ -n $(git -C "$root" status --porcelain) ]]; then
    source_state=working-tree
fi
mkdir -p -- "$4"
output=$(cd -- "$4" && pwd -P)

name="orbitjob-install-$version"
archive="$name.tar.gz"
platforms=(linux/amd64 linux/arm64 darwin/amd64 darwin/arm64)
if [[ ${5:-} == --host-only ]]; then
    host_platform="$(go env GOHOSTOS)/$(go env GOHOSTARCH)"
    case $host_platform in
        linux/amd64|linux/arm64|darwin/amd64|darwin/arm64) ;;
        *) printf 'Unsupported local packaging platform: %s\n' "$host_platform" >&2; exit 1 ;;
    esac
    platforms=("$host_platform")
    archive="$name-${host_platform/\//-}-local.tar.gz"
fi
chart="orbitjob-${version#v}.tgz"
artifacts=("$archive" "$archive.sha256")
if [[ ${5:-} != --host-only ]]; then
    artifacts+=("$chart")
fi
for file in "${artifacts[@]}"; do
    if [[ -e $output/$file || -L $output/$file ]]; then
        printf 'Output already exists: %s\n' "$output/$file" >&2
        exit 1
    fi
done

# Staging and child build temporaries must not change the source's Git status.
temporary_parent=$(cd -- "${TMPDIR:-/tmp}" && pwd -P)
case "$temporary_parent/" in
    "$root/"*) temporary_parent=$(cd -- /tmp && pwd -P) ;;
esac
work=$(mktemp -d "$temporary_parent/orbitjob-package.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
export TMPDIR="$work"
bundle="$work/$name"
mkdir -- "$bundle" "$bundle/bin"

# These paths match the seven image definitions in charts/orbitjob/values.yaml.
# Writing all seven receipts first fails closed on an incomplete publication.
image_digest() {
    local component=$1 digest
    if [[ ! -f $receipts/$component.digest ]]; then
        printf 'Missing image digest receipt: %s\n' "$component" >&2
        return 1
    fi
    digest=$(cat "$receipts/$component.digest")
    if [[ ! $digest =~ ^sha256:[0-9a-f]{64}$ ]]; then
        printf 'Invalid image digest receipt: %s\n' "$component" >&2
        return 1
    fi
    printf '%s\n' "$digest"
}

admin=$(image_digest admin-api)
scheduler=$(image_digest scheduler)
operator=$(image_digest operator)
migrate=$(image_digest migrate)
bootstrap=$(image_digest bootstrap)
archive_server=$(image_digest log-archive)
admission=$(image_digest admission)

cat > "$bundle/release-images.yaml" <<EOF
global:
  imageRegistry: "$registry"
  imageTag: "$version"
images:
  admin: {repository: orbitjob-admin-api, tag: "$version", digest: "$admin"}
  scheduler: {repository: orbitjob-scheduler, tag: "$version", digest: "$scheduler"}
  migrate: {repository: orbitjob-migrate, tag: "$version", digest: "$migrate"}
  bootstrap: {repository: orbitjob-bootstrap, tag: "$version", digest: "$bootstrap"}
operator:
  image: {repository: orbitjob-operator, tag: "$version", digest: "$operator"}
logs:
  image: {repository: orbitjob-log-archive, tag: "$version", digest: "$archive_server"}
admission:
  image: {repository: orbitjob-admission, tag: "$version", digest: "$admission"}
EOF

printf 'version=%s\nrevision=%s\nsource=%s\n' "$version" "$revision" "$source_state" > "$bundle/RELEASE"

helm package "$root/charts/orbitjob" --destination "$bundle"
helm template release-check "$bundle/$chart" --namespace release-check \
    -f "$bundle/release-images.yaml" \
    --set operator.namespaceTenants=tasks=00000000000000000000000001 > "$work/rendered.yaml"
for component in admin-api scheduler operator migrate bootstrap log-archive admission; do
    digest=$(image_digest "$component")
    image="$registry/orbitjob-$component:$version@$digest"
    if ! grep -Fq -- "$image" "$work/rendered.yaml"; then
        printf 'The packaged chart did not render the published image: %s\n' "$image" >&2
        exit 1
    fi
done
cp -- "$root/LICENSE" "$bundle/LICENSE"
printf '# OrbitJob installation package\n\n' > "$bundle/README.md"
if [[ ${5:-} == --host-only ]]; then
    printf 'Local installation candidate. Host executables are provided for `%s` only.\n\n' "$host_platform" >> "$bundle/README.md"
fi
cat >> "$bundle/README.md" <<'EOF'
Compare the archive's SHA-256 with the value from the release or internal
delivery record before extracting it. Inside the extracted directory, run
`sha256sum -c SHA256SUMS` on Linux or `shasum -a 256 -c SHA256SUMS` on macOS.
The `RELEASE` file identifies the selected source revision and version.
Keep the Chart, `release-images.yaml`, database configuration binary and
`orbitjob` CLI from that same package.

For a new installation, start with the [prerequisites](docs/setup/prerequisites.md)
and [installation guide](docs/setup/installation.md) included here.

For an existing installation, [select the installation from your administration
workstation](docs/setup/installation.md#continue-operations-from-another-administration-workstation)
and [run the packaged CLI](docs/setup/installation.md#use-the-packaged-cli).
[Verify the Console address and installation](docs/setup/installation.md#verify-the-installation)
before handing it to another team. A loopback address can only be opened on
the machine running the port-forward. For team access, verify the configured
HTTPS address from the receiving team's network.

After installation, follow the [first Job tutorial](docs/tutorials/first-job.md).
Use the included guides to [follow its accepted request](docs/tasks/trigger-and-observe.md#follow-the-accepted-request)
and [read retained output](docs/tasks/read-logs.md).
EOF
printf '\nAdditional reference material is available at the [recorded repository revision](https://github.com/s3loy/orbitjob/tree/%s/docs).\n' \
    "$revision" >> "$bundle/README.md"

# Include the reader's path from installation through the first Job and log check.
installation_docs=(
    CHANGELOG.md
    SECURITY.md
    api/openapi.yaml
    docs/setup/prerequisites.md
    docs/setup/installation.md
    docs/architecture.md
    docs/ci.md
    docs/cli.md
    docs/concepts/execution-model.md
    docs/database-setup.md
    docs/accounts.md
    docs/execution-logs.md
    docs/known-issues.md
    docs/loadtest-guide.md
    docs/local-deployment.md
    docs/local-maintenance.md
    docs/operations/backup-and-recovery.md
    docs/operations/monitoring.md
    docs/operations/registry-mirrors.md
    docs/operations/troubleshooting.md
    docs/operations/upgrading.md
    docs/reference/access-policies.md
    docs/reference/configuration.md
    docs/reference/http-conventions.md
    docs/reference/workload-resources.md
    docs/tasks/call-api.md
    docs/tasks/cancel-a-run.md
    docs/tasks/checks-and-slos.md
    docs/tasks/functions-and-workflows.md
    docs/tasks/manage-access.md
    docs/tasks/manage-jobs.md
    docs/tasks/read-logs.md
    docs/tasks/trigger-and-observe.md
    docs/tutorials/first-job.md
)
for doc in "${installation_docs[@]}"; do
    mkdir -p -- "$bundle/$(dirname -- "$doc")"
    cp -- "$root/$doc" "$bundle/$doc"
done

# Keep repository-only references at the revision recorded in RELEASE and
# reject missing files or Markdown fragments before producing an archive.
python3 "$root/scripts/package_documentation.py" "$root" "$bundle" "$revision"

(
    cd -- "$root"
    for platform in "${platforms[@]}"; do
        os=${platform%/*}
        arch=${platform#*/}
        CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath \
            -o "$bundle/bin/orbitjob-configure-$os-$arch" ./cmd/configure
        CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath \
            -ldflags "-X main.releaseVersion=$version -X main.releaseRevision=$revision -X main.releaseSource=$source_state" \
            -o "$bundle/bin/orbitjob-$os-$arch" ./cmd/orbitjob
    done
)

checksum() {
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum "$@"
    else
        shasum -a 256 "$@"
    fi
}

(
    cd -- "$bundle"
    checksum LICENSE README.md RELEASE release-images.yaml "$chart" \
        "${installation_docs[@]}" bin/orbitjob-* > SHA256SUMS
)
(
    cd -- "$work"
    # Use a portable archive without host filesystem attributes.
    COPYFILE_DISABLE=1 tar --format=ustar -czf "$archive" "$name"
    checksum "$archive" > "$archive.sha256"
)

# Keep the chart available to existing helm-chart artifact consumers.
if [[ ${5:-} != --host-only ]]; then
    mv -- "$bundle/$chart" "$output/"
fi
mv -- "$work/$archive" "$work/$archive.sha256" "$output/"
printf 'Installation package: %s/%s\n' "$output" "$archive"
