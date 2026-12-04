> Repository source: docs/tasks/manage-access.md. References marked repository require a source checkout.

# Manage workspace access

Add an account to a workspace or issue a named API key to a script. First
identify the actions the caller needs in the target workspace. For example,
someone who can trigger a job needs separate grants to follow the run or
read its output.

## Before you begin

- Sign in to the trusted Console address with your own account. For member
  and API-key tasks, select the target workspace. Membership changes require
  an active administrator membership there. Creating a workspace or an
  account requires an installation administrator.
- Confirm that your effective policies allow the access you intend to grant.
  Delegation checks Deny statements and permission boundaries as well as Allow.
- Be ready to confirm your password for member-list reads and browser access
  writes. Password confirmation lasts 15 minutes. Have a private delivery
  channel and secret store ready before creating a one-time automation key.

## Select the required capabilities

| Task | Required actions |
|---|---|
| Find and inspect jobs | `job:List`, `job:Get` |
| Create or update typed job definitions | `job:Apply` |
| Trigger a job | `job:Trigger` |
| List and inspect runs | `instance:List`, `instance:Get` |
| Cancel a run | `instance:Cancel` |
| Read or download job-run logs | `instance:ReadLogs` |
| Delete job-run logs | `instance:DeleteLogs` |
| Create/update a Function | `function:Create`, `function:Update`, respectively |
| Invoke a Function | `function:Invoke` |
| Read/delete Function logs | `function:ReadLogs`, `function:DeleteLogs`, respectively |
| Create/update a Workflow definition | `workflow:Apply` |
| Trigger or cancel a Workflow run | `workflow:Trigger` |
| Pause execution admission | The source kind's `ManageExecution` action |

Collection and detail reads have independent actions for Checks, SLIs, SLOs,
budgets and alerts. A grant for a parent definition does not imply every derived
read. Explicit Deny and policy boundaries remain effective even when another
policy allows an action.

A collection list or summary requires its List action across the complete
query scope. An item-level Deny of that List action refuses the whole request
before reading rows or counts. A Deny of Get alone does not prohibit List.
Policy, resource-group and API-key inventories cover the complete tenant;
their List grants must cover that scope, including for group-bound credentials.

Job, Workflow and instance operations require credentials without a resource-group
restriction when they cannot enforce group scope. Checks, Functions and monitoring
operations resolve their persisted parent group. A request reference or guessed
resource ID grants no permission.

## Set up a workspace for a team

1. As an installation administrator, open **Administration → Workspaces**.
   Select **New workspace**, enter a display name and a unique slug, then
   select **Create workspace**. Find the new row by its slug.
2. Use **Manage members** on that row to add the team's accounts with the
   access they need.
3. Give the team the trusted Console address and the workspace name and slug.
   Have a recipient sign in with their own account and confirm the workspace
   in **Account → Open workspace**. If the workspace is absent, check the
   membership in its **Manage members** view.
4. Before telling the team it can run workloads, open **Execution setup** in
   the new workspace's row. When the namespace is unassigned, give the
   installation operator the ID from **Copy workspace ID** and follow the
   namespace assignment procedure (repository: `../setup/installation.md#add-an-execution-namespace-for-another-workspace`).
   Select **Recheck execution setup** after the configuration changes and
   verify that the intended namespace appears.

## Add a Console member

Open **Administration → Accounts** in the intended workspace. Check the slug
below **Members of** before changing access, especially when two workspaces
share a display name. Choose the work the member will do. **Build workloads**
lets a colleague create, edit, run and diagnose Jobs and Workflows in one
workspace. **Review runs** grants
read access to execution results. **Run workloads** adds execution actions
and log reads. **Manage members** also grants workspace membership management.
Choose **Custom policies** for a distinct action or resource scope.

Enter the existing account's username and select **Add member**. For a new
account, first complete account creation (repository: `../accounts.md#create-an-account`).
An installation administrator can check **Password setup pending** in
**Installation accounts** and replace the setup link if the holder loses it.
To update an existing member, select **Change access**, review the new role
and policy selection and select **Save access**. Delegation is limited to your
effective grants and policy boundary. For a narrower authoring grant, see
grant Job authoring access (repository: `../accounts.md#grant-job-authoring-access`).

Before managing a temporary grant, read **Assigned policies** and any policy
boundary on the member's row. Select a named policy on the row to review its
saved actions and resource scopes. Close the document to return to the same
member. The document shows one policy. Ask the member to
check the exact action and resource (repository: `../accounts.md#check-a-specific-permission`)
when the decision depends on their effective access. A name can be unavailable
when the workspace policy directory cannot return the matching policy.

When the temporary work ends, select **Disable member** on the intended row
and verify its **Disabled** status.

If the member's access changes while **Change access** is open, OrbitJob keeps
the draft visible and stops the save. Select **Load current access** to replace
the draft with the saved role and policies. Review the latest settings, reapply
the intended edit and select **Save access**. Only committed updates appear in
[Access history](#review-a-members-access-history).

Membership controls access to the workspace. Check **Administration →
Workspaces → Execution setup** in the workspace's row to confirm the
namespace mapping. When the workspace needs its first execution namespace,
follow the namespace assignment procedure (repository: `../setup/installation.md#add-an-execution-namespace-for-another-workspace`).

Account disablement and password reset are installation-wide operations
reserved for installation administrators. See [account
administration](../accounts.md#invite-and-manage-members).

## Hand off workspace administration

1. In **Administration → Accounts**, verify the workspace slug. Add the
   successor with **Manage members**, or use **Change access** to assign that
   role to an existing member.
2. Have the successor sign in with their own password and open **Administration →
   Accounts** in that workspace. Confirm that they can see the member list and
   the controls for adding a member or changing access.
3. Use **Change access** or **Disable member** on the departing administrator's
   row. OrbitJob rejects a change that removes the workspace's last active
   administrator. A successor must have an active account with a password set
   and an active workspace administrator membership.

Complete this handoff before an installation administrator disables the
departing person's account as part of regular offboarding. See [workspace
administration without an active administrator](../known-issues.md#workspaces-without-an-active-administrator).

## Grant access to specific Jobs and Runs

In **Administration → Accounts**, select **Custom policies** and choose
**Create policy** when the appropriate policy does not exist. A new guided
policy starts with no actions. Set the resource scope and select the actions
needed for the handoff. Select a task template only when its listed actions
match the required grant. Use **Advanced JSON** for multiple statements with
different resource scopes.

For an existing Job, use its active revision ID with `job:Get` and
`job:Trigger` when the colleague must inspect it and start a manual run.
For an existing Run, use its ledger ID with `instance:Get` and
`instance:Cancel` when the colleague must inspect it and request cancellation.
Add `instance:ReadLogs` to the same Run scope when the colleague also needs
its logs. Keep these in separate statements when the Job and Run have
different resource IDs.

Assign the policy to the existing account and share the workspace name and
the Job and Run detail links. The colleague can open the workspace and verify
the granted actions from those detail pages. Workspace-wide list requests
can return HTTP 403 under an exact-resource policy. A Job detail link uses
the active revision ID, which can change after a new projection. See
Job detail links (repository: `../known-issues.md#job-detail-links-can-expire-after-an-update`).

For a read-only script, attach the Run policy to its dedicated API key and
give the caller the Run link and workspace tenant ID. Use `instance:Get` and
add `instance:ReadLogs` only when the script needs retained output. Follow
[Read a Run by ID](call-api.md#read-a-run-by-id) to verify the caller's access.

## Hand off a resource group's Checks

1. In **Administration → Policies**, set **Resource scope** to the intended
   group and select `check:List` and `check:Get`. In **Accounts**, assign the
   policy to the colleague. Review the selected policies before saving access.
2. Open **Administration → Resource groups** and use **Open Checks** in the
   group's row. Share that Checks link. It identifies both the workspace and
   the group.
3. The recipient opens the link with their own account. If a different
   workspace is active, confirm the workspace named in the Console. Verify the
   group shown above the list and open an allowed Check. The link retains the
   group through search, paging, refresh and return from a Check detail.

The list requires `check:List` across the selected group. Opening a Check
requires `check:Get`. For a grant limited to individual Checks, share their
detail links. The ordinary **Checks** navigation requests the workspace list.
A group-bound credential selects its group implicitly; the same complete-scope
check applies to that request.

## Share a Job for review

Open the Job in its owning workspace and select **Copy Job link**. The link
includes the workspace and the open Job view. The recipient needs membership
in that workspace and permission to read the Job. Editing its definition and
triggering a run require separate grants. When the installation confirms that
an action is denied, the Job detail omits the corresponding control.

If a different workspace is active, the Console shows the target workspace and
asks the recipient to open it before requesting the Job. The recipient can open
the link in a new browser tab to keep their current workspace and page available.

If the target workspace is unavailable to the recipient, the Console retains
their current workspace. A Job link also refers to a specific revision. If the
revision has changed, use Jobs in the owning workspace (repository: `../known-issues.md#job-detail-links-can-expire-after-an-update`)
to reopen the active definition by name.

## Review a member's access history

In the relevant workspace, open **Administration → Accounts**. Find the
member and select **Access history**. An active workspace administrator can
read the history after confirming their password within the preceding 15
minutes. The view lists up to 20 saved membership updates, newest first. Each
row shows the update category, time and record number, any recorded role or
status, and the actor when that identity is available. Initial membership and
other administrative activity have separate records outside this view.

Select **Copy** on a row to share its record number and details with a
colleague. A workspace administrator who receives those details can reopen the
same member's history and compare the record number while the update is in the
displayed range. To record an access edit, select **Save access** in
**Change access** and wait for confirmation.

## Issue an automation key

You need `apikey:Create` for the target workspace and permission to delegate
all selected grants. Listing existing keys requires `apikey:List`. Confirm
your password within the preceding 15 minutes before creating the key.

1. Open **Administration → API keys** in the owning workspace. In
   **API connection details**, copy the API origin and workspace ID for the caller.
2. Select **New API key**, name it for its caller and select the minimum
   required policies. Review the complete **Selected** list, which includes
   policies outside the current search results.
3. Review any permission boundary and resource group under
   **Advanced access restrictions**, then select **Create API key**.
4. Copy the one-time secret to its intended secret store, then select
   **Discard key** to close the reveal.

Each successful creation clears the form for the next caller, including its
policies, permission boundary and resource group. An API key with no grants
can authenticate. Protected operations still require an applicable grant.

Use a separate key for each caller so its identity and revocation are
independent. For a planned replacement, create the new key with the required
scope while the current key is active. Configure the caller to use the new
key and verify an authorized request from that caller. Then locate the old
key in **API keys**, select **Revoke**, and confirm. Verify that the old key
is rejected and the caller continues to work with the replacement. Revoke a
known compromised key as soon as possible. Keep installation bootstrap keys
out of ordinary workloads.

If the create response is lost or the page reloads before you discard the
one-time result, reopen **Administration → API keys** in the same tab,
account session and workspace. The recovery entry shows the requested name and,
if the server response arrived, the confirmed key prefix. Select **Refresh**
and inspect the key list. Revoke a key only when you can identify it as the
unwanted result of that request. Select **I reconciled the key creation** after
reviewing the outcome to enable another creation.

The Console requires an explicit create action for each request. The one-time
secret is available only in memory until you discard it, reload the page or
disconnect. Signing out clears the recovery entry.

## Review workspace keys during offboarding

Open **Administration → API keys** and confirm the management workspace.
For an active key, select **Review access** to see its saved policy bindings,
permission boundary and resource group. Expand an available policy name to
read its document. Reading policy documents and group names requires separate
workspace access. If the Console reports **Saved access details unavailable**,
the inventory has not established the key's grants.

Disabling a member or a Console account affects personal access. Workspace
API keys have their own revocation controls. Confirm the key's automation
caller with the team before replacing or revoking it. The saved bindings
describe access scope. They do not identify the person responsible for the
caller or establish the result of a particular API request.

## Retire a workspace policy

Open **Administration → Policies** in the owning workspace, locate the policy
and select **Delete**. OrbitJob reports a blocking reference when the policy
is still assigned to a member, used as a member's permission boundary, or
bound to an API key. Disabled memberships and revoked API keys retain their
references.

For a member's policy assignment, go to **Administration → Accounts** and
select **Change access** for that member. Choose the replacement access,
review the complete policy list and select **Save access** before retrying
the deletion. To replace a member's permission boundary, use the member
access API described in Accounts (repository: `../accounts.md#replace-a-permission-boundary`).
Changes to a membership take effect on its next authorized request.

## Diagnose access failures

For a 401, sign in again or check the API credential. For a 403, check the active workspace,
membership status, exact action, resource scope, explicit Deny and policy
boundary. Installation-administrator status alone does not grant workspace
workload access. Escalating a key's scope is not a substitute for identifying
the missing intended grant.

See security model (repository: `../../SECURITY.md`) for the database, Kubernetes, session
and log boundaries that apply alongside HTTP authorization.

See [access policy reference](../reference/access-policies.md) for document fields,
resource patterns, Deny precedence and permission boundaries.
