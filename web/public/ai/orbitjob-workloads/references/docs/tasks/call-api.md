> Repository source: docs/tasks/call-api.md. References marked repository require a source checkout.

# Call the Admin API

Use a named API key to [read a specific Run](#read-a-run-by-id) for a handoff
or [trigger a job](#trigger-one-run) for a new execution. When triggering a job,
save the receipt so you can find the same execution after a lost response.
A second trigger with a new request key can start a second run.

## Before you begin

Before opening a terminal, obtain:

- The installation's trusted API origin and the target workspace's tenant ID.
- A dedicated API key with the actions for your task. Reading a Run needs
  `instance:Get`; the complete trigger flow needs `job:List`, `job:Get`,
  `job:Trigger`, `instance:List` and `instance:Get`. Job and instance routes
  require credentials without a resource-group restriction.
- An interactive Bash terminal, `curl` 7.87.0 or later, `uuidgen` and `jq`.

Ask a workspace administrator to [issue an automation key](manage-access.md#issue-an-automation-key)
if you do not have one. Use
**Administration → API keys → API connection details** to copy the origin and
workspace ID for an issued key. For a tenant key, you can also
read its `tenant_id` from `GET /api/v1/identity`. Platform keys must explicitly
select an authorized tenant on each of the job and instance requests below.
Tenant keys may send their own tenant ID.

Use HTTPS outside explicitly configured loopback development. Enter an origin
containing only scheme, host and optional port. Paste each example as a
complete block in an interactive Bash terminal. When prompted, enter the
issued key without echo or shell history. The examples use `curl` 7.87.0
or later for `--url-query` and `--fail-with-body`, `uuidgen` for a
request key and `jq` to handle strings in the request and receipt.

```bash
unset ORBITJOB_API_URL ORBITJOB_TENANT_ID ORBITJOB_API_KEY
if {
  printf '%s' 'Trusted Admin API origin: ' >&2 &&
  IFS= read -r ORBITJOB_API_URL &&
    [[ $ORBITJOB_API_URL =~ ^https://([a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(:[0-9]+)?$ ||
       $ORBITJOB_API_URL =~ ^http://(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$ ]] &&
  printf '%s' 'Target workspace tenant ID: ' >&2 &&
  IFS= read -r ORBITJOB_TENANT_ID &&
    [[ $ORBITJOB_TENANT_ID =~ ^[A-Za-z0-9]+$ ]] &&
  printf '%s' 'Issued API key: ' >&2 &&
  IFS= read -r -s ORBITJOB_API_KEY &&
  printf '\n' >&2 &&
    [[ -n $ORBITJOB_API_KEY && $ORBITJOB_API_KEY != *[[:space:]]* ]]
} </dev/tty; then
  export ORBITJOB_API_URL ORBITJOB_TENANT_ID ORBITJOB_API_KEY
else
  unset ORBITJOB_API_URL ORBITJOB_TENANT_ID ORBITJOB_API_KEY
  printf '\nEnter the intended origin, tenant ID and key before continuing.\n' >&2
  false
fi
```

Continue only after all connection inputs are accepted. Send the key in
the Authorization header. The installation's machine-readable contract is
at `$ORBITJOB_API_URL/openapi.json`. The source contract is [OpenAPI](../../openapi.yaml).

Preserve numeric IDs with lossless JSON parsing and follow each collection's
pagination contract. See [HTTP client conventions](../reference/http-conventions.md)
for exact int64 values, identifier types, time windows and trace diagnostics.

## Read a Run by ID

For read-only automation, obtain the Console Run link and workspace tenant ID
from the handoff. The link's `/console/runs/{id}` path contains the ledger ID.
Ask for a key with `instance:Get` on that Run. Include `instance:ReadLogs` on
the same Run when the caller needs [retained output](read-logs.md#read-an-archive-through-the-api).
An exact Run read can succeed even when the key cannot list Jobs or Runs.

```bash
(
  set -e
  printf '%s' 'Ledger Run ID: ' >&2
  IFS= read -r RUN_ID || exit 1
  [[ $RUN_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf 'Authorization: Bearer %s\n' "${ORBITJOB_API_KEY:?Connect to the API first}" |
    curl --silent --show-error --fail-with-body --header @- \
      --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}" \
      --write-out '%{stderr}HTTP %{http_code} Retry-After: %header{retry-after}\n' \
      "${ORBITJOB_API_URL:?}/api/v1/instances/$RUN_ID"
) </dev/tty
```

Read the Run phase and Attempt records from the response body. The command
writes the HTTP status and any retry delay to standard error. On a temporary
`503`, honor `Retry-After` when present and retry the same read within a
bounded wait. Keep the Run ID when passing the result to another caller.
Only `Succeeded`, `Failed` and `Canceled` establish terminal Run outcomes.

## Read available jobs

Use a key with `job:List` in the target workspace. The list returns up to
20 active projected revisions in this example. Follow the collection's
pagination contract when the intended Job is on a later page.

```bash
curl --silent --show-error --fail-with-body \
  -H "Authorization: Bearer ${ORBITJOB_API_KEY:?}" \
  --url-query "tenant_id=${ORBITJOB_TENANT_ID:?}" \
  --url-query 'limit=20' \
  "${ORBITJOB_API_URL:?}/api/v1/jobs"
```

The response's `items` are active projected job revisions in the authorized
workspace. Record the intended item's numeric `id` and `source_uid`. Listing
requires `job:List`. Use `GET /api/v1/jobs/{id}` with `job:Get` to review its
namespace and execution configuration before triggering. Job and instance
routes require credentials without a resource-group restriction.

## Trigger one run

Use a private working directory dedicated to this execution. Enter the exact
decimal revision ID and source UID from the same job list entry. Keep the ID
as text. The block saves one request with a fresh key and refuses to overwrite
an existing request file. Keep that file for retries.

```bash
(
  set -e
  set -C
  umask 077
  printf '%s' 'Active Job revision ID: ' >&2
  IFS= read -r JOB_ID || exit 1
  [[ $JOB_ID =~ ^[1-9][0-9]{0,18}$ ]] || { printf 'Enter a positive decimal ID.\n' >&2; exit 1; }
  printf '%s' 'Job source UID from the same list entry: ' >&2
  IFS= read -r SOURCE_UID || exit 1
  [[ -n $SOURCE_UID ]] || exit 1
  REQUEST_KEY=$(uuidgen) || exit 1
  [[ -n $REQUEST_KEY ]] || exit 1
  jq -n --arg api_url "${ORBITJOB_API_URL:?}" \
    --arg tenant_id "${ORBITJOB_TENANT_ID:?}" \
    --arg job_id "$JOB_ID" --arg source_uid "$SOURCE_UID" \
    --arg request_key "$REQUEST_KEY" \
    '{api_url: $api_url, tenant_id: $tenant_id, job_id: $job_id, source_uid: $source_uid, request_key: $request_key}' \
    > orbitjob-trigger-request.json
) </dev/tty
```

In the same directory, use the issued key to inspect the saved target. The
command checks that the saved connection matches the current connection and
that the revision belongs to the selected workspace and source. Review its
namespace, name and execution settings before typing the confirmation. The
trigger requires `job:Trigger` and takes no body.

If the response is lost, keep the original files. If a receipt exists, follow
it. Otherwise, [recover the trigger](#recover-a-trigger-without-its-receipt)
using the original request. To retry an active revision, return to the same
directory and reconnect with the same API URL, tenant and credential before
using this block again. It sends the original request key. A human session
and an API key identify different authenticated principals.

If the original revision is inactive or paused, use the read-only recovery
request. Keep the original revision and request key when looking for the
earlier run.

```bash
(
  set -e
  umask 077
  request_file=orbitjob-trigger-request.json
  jq -e --arg url "${ORBITJOB_API_URL:?}" --arg tenant "${ORBITJOB_TENANT_ID:?}" \
    '.api_url == $url and .tenant_id == $tenant' "$request_file" >/dev/null || exit 1
  JOB_ID=$(jq -er '.job_id | strings | select(test("^[1-9][0-9]{0,18}$"))' "$request_file") || exit 1
  SOURCE_UID=$(jq -er '.source_uid | strings | select(length > 0)' "$request_file") || exit 1
  REQUEST_KEY=$(jq -er '.request_key | strings | select(length > 0)' "$request_file") || exit 1
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}")
  job_url="${ORBITJOB_API_URL:?Connect to the API first}/api/v1/jobs/$JOB_ID"
  job=$("${api[@]}" "$job_url") || exit 1
  if ! jq -e --arg source "$SOURCE_UID" --arg tenant "$ORBITJOB_TENANT_ID" \
    '.source_uid == $source and .tenant_id == $tenant' >/dev/null <<< "$job"; then
    printf 'The revision belongs to a different source or workspace.\n' >&2
    exit 1
  fi
  printf '%s\n' "$job"
  printf 'If the job and workspace match, type "trigger %s": ' "$JOB_ID" >&2
  IFS= read -r CONFIRM || exit 1
  [[ $CONFIRM == "trigger $JOB_ID" ]] || exit 1

  draft=$(mktemp ./orbitjob-trigger-receipt.XXXXXXXX) || exit 1
  trap 'rm -f -- "$draft"' EXIT
  HTTP_STATUS=$("${api[@]}" --output "$draft" --write-out '%{http_code}' \
    -X POST -H "X-OrbitJob-Idempotency-Key: $REQUEST_KEY" "$job_url/trigger") || exit 1
  case "$HTTP_STATUS" in
    200|201) ;;
    *) printf 'Unexpected trigger status: %s\n' "$HTTP_STATUS" >&2; exit 1 ;;
  esac
  jq -es 'length == 1 and (.[0].occurrence_key | type == "string" and length > 0)' \
    "$draft" >/dev/null || exit 1
  mv -f -- "$draft" orbitjob-trigger-receipt.json || exit 1
  cat orbitjob-trigger-receipt.json
) </dev/tty
```

The API returns 201 when it creates a JobRun and 200 when it reconciles an
existing JobRun. The command saves a receipt only if it gets one of those
responses with a nonempty occurrence key. The following 201 response has an
empty phase because the Operator has yet to observe the resource. Use the
occurrence key to find the ledger ID and execution state in the next step.

```json
{
  "namespace": "workloads",
  "name": "invoice-check-fbefe28332774a158c30630eb1249157168bff50a1a705b9b3728b3cd25986ee",
  "occurrence_key": "fbefe28332774a158c30630eb1249157168bff50a1a705b9b3728b3cd25986ee",
  "trigger": "Manual",
  "phase": "",
  "created": true
}
```

The API trims the request key and accepts up to 128 bytes after trimming.
Without a key it assigns a fresh identity on each trigger. A keyed occurrence is
scoped to the tenant, source UID and selected revision ID. Changing the
revision or key can request another run. Reconciliation relies on retained
identity records.

## Observe the request

While connected to the same workspace, run this block from the directory
containing the saved request and receipt. It looks up the exact pair of
`source_uid` and `occurrence_key`. This requires independent `instance:List` access.

```bash
(
  set -e
  request_file=orbitjob-trigger-request.json
  jq -e --arg url "${ORBITJOB_API_URL:?}" --arg tenant "${ORBITJOB_TENANT_ID:?}" \
    '.api_url == $url and .tenant_id == $tenant' "$request_file" >/dev/null || exit 1
  SOURCE_UID=$(jq -er '.source_uid | strings | select(length > 0)' "$request_file") || exit 1
  OCCURRENCE_KEY=$(jq -er '.occurrence_key | strings | select(length > 0)' orbitjob-trigger-receipt.json) || exit 1
  api=(curl --silent --show-error --fail-with-body \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    --url-query "tenant_id=${ORBITJOB_TENANT_ID:?Select the workspace first}")
  "${api[@]}" --url-query "source_uid=$SOURCE_UID" --url-query "occurrence_key=$OCCURRENCE_KEY" \
    "$ORBITJOB_API_URL/api/v1/instances"
)
```

If the list is empty, wait a few seconds and repeat the lookup. Under Forbid
concurrency, the Operator can hold this request behind an earlier execution
before writing its ledger row. Set a time limit for polling and keep the
receipt if no match appears. When a match appears, use its exact ledger `id`
to [read the Run and Attempts](#read-a-run-by-id).

Use `POST /api/v1/instances/{id}/cancel` with `instance:Cancel` to request a
stop, then continue observing. Read or download archives with the independent
`instance:ReadLogs` action. See [cancellation](cancel-a-run.md) and
[logs](read-logs.md).

## Recover a trigger without its receipt

Keep `orbitjob-trigger-request.json` and use the original workspace and
credential. On installations whose OpenAPI lists **Recover a retained manual
trigger identity**, `GET /api/v1/jobs/{id}/trigger` accepts the saved revision
ID, `source_uid`, and original `X-OrbitJob-Idempotency-Key`. It requires
`job:Trigger` for the original Job revision and reads the retained ledger
under the same authenticated principal. It can identify an inactive revision.

Run this block from the same private directory if you have the request file
and are missing its receipt. A successful read saves the occurrence identity
for the lookup under [Observe the request](#observe-the-request).

```bash
(
  set -e
  umask 077
  request_file=orbitjob-trigger-request.json
  if [[ -e orbitjob-trigger-receipt.json ]]; then
    printf 'The receipt is already present. Continue with Observe the request.\n' >&2
    exit 1
  fi
  jq -e --arg url "${ORBITJOB_API_URL:?}" --arg tenant "${ORBITJOB_TENANT_ID:?}" \
    '.api_url == $url and .tenant_id == $tenant' "$request_file" >/dev/null || exit 1
  JOB_ID=$(jq -er '.job_id | strings | select(test("^[1-9][0-9]{0,18}$"))' "$request_file") || exit 1
  SOURCE_UID=$(jq -er '.source_uid | strings | select(length > 0)' "$request_file") || exit 1
  REQUEST_KEY=$(jq -er '.request_key | strings | select(length > 0)' "$request_file") || exit 1
  draft=$(mktemp ./orbitjob-trigger-lookup.XXXXXXXX) || exit 1
  trap 'rm -f -- "$draft"' EXIT
  HTTP_STATUS=$(curl --silent --show-error --output "$draft" --write-out '%{http_code}' \
    -H "Authorization: Bearer ${ORBITJOB_API_KEY:?Connect to the API first}" \
    -H "X-OrbitJob-Idempotency-Key: $REQUEST_KEY" \
    --url-query "tenant_id=$ORBITJOB_TENANT_ID" --url-query "source_uid=$SOURCE_UID" \
    "$ORBITJOB_API_URL/api/v1/jobs/$JOB_ID/trigger") || exit 1
  case "$HTTP_STATUS" in
    200) ;;
    404) printf 'The original trigger remains unconfirmed. Keep the saved request.\n' >&2; exit 1 ;;
    *) printf 'Trigger recovery returned HTTP %s. Keep the saved request.\n' "$HTTP_STATUS" >&2; exit 1 ;;
  esac
  jq -es --arg source "$SOURCE_UID" \
    'length == 1 and (.[0] | .source_uid == $source and (.occurrence_key | test("^[0-9a-f]{64}$")))' \
    "$draft" >/dev/null || exit 1
  mv -- "$draft" orbitjob-trigger-receipt.json
)
```

An HTTP 200 confirms that the ledger retained this request. A 404 may occur
while admission is pending or after evidence has been pruned. Keep the request
and repeat the read within a bounded wait. If your installation has no recovery
endpoint, or the read remains unconfirmed, follow the
[uncertain trigger procedure](trigger-and-observe.md#recover-an-uncertain-trigger)
with the original identity before requesting additional work.

## Read the current budget of one objective

Obtain the objective's numeric ID from its **SLOs** address, the API origin
and the workspace ID. Obtain a key with `slo:GetBudget` for that objective.
Request `GET /api/v1/slos/{id}/budget` with the key and the owning tenant.
Record the returned `status`, `window_start` and `window_end`. An
`unevaluated` budget has no evaluation for that window.

Reading the objective configuration, listing objectives and reading budget
history require separate grants.

## Handle failures

| Result | Client action |
|---|---|
| 400 or 413 | Correct the request or body size before retrying. The Admin body limit is 1 MiB. |
| 401 | Authentication was rejected. Obtain a valid credential; do not interpret it as a workload result. |
| 403 | Check the exact action, target, membership, Deny and boundary. Repeated submission does not resolve authorization. |
| 404 | Verify the target and scope; resource absence in this view does not prove that workload code never ran. |
| 409 | Reload current state and review the contract's version or identity conflict. |
| 429 | Increase the delay between retries, add random jitter and limit the number of retries or total wait. When retrying this trigger, use the saved request and the same credential. |
| 5xx, transport error or lost response | Preserve the original request. Observe or reconcile its result before requesting new work. |

Authentication and permission storage outages can return 503 while the current
credential remains valid. Honor `Retry-After` when present. Job triggers and
instance cancels share a dedicated request bucket. See HTTP rate limits (repository: `../reference/configuration.md#http-rate-limits`)
for Helm defaults, process fallbacks and burst sizes.

Definition saves, Function creation and versioned updates have their own
identity and concurrency requirements. Reuse the exact retained request only
where that route defines reconciliation. A generic HTTP retry policy cannot
safely replay every mutation. See [manage jobs](manage-jobs.md) and
[Functions and Workflows](functions-and-workflows.md).
