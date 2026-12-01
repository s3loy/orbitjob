# Console accounts and workspace access

If you have an account, open the Console address supplied by your installation
operator and [sign in to your workspace](#sign-in-and-choose-a-workspace).
An installation administrator can [create an account](#create-an-account) for
you. A workspace administrator can then [grant that account access](#invite-and-manage-members).
OrbitJob uses personal usernames and passwords. Scripts authenticate separately with named API keys in
`Authorization: Bearer <key>`. Each personal account has its own stable user ID.

API keys, including the bootstrap key, cannot sign in to the Console.
OIDC, passkeys, email delivery and multifactor authentication are unavailable.

## Sign in and choose a workspace

1. Open the installation's trusted `/console/` address. Enter your username
   and password and select **Sign in**.
2. Under **Account**, select an active workspace and choose **Open workspace**.
   The selector shows each workspace's display name and slug. Use the slug
   when two workspaces have the same display name. If you have an account but
   no active workspace, give your username to that workspace's administrator.

By default, sign-in creates a browser-session cookie with an eight-hour absolute
server lifetime. Select **Stay signed in on this device** to use a persistent
cookie with a seven-day absolute server lifetime. Requests
and polling do not extend either lifetime. At expiry, sign in again. Browser
session restoration can retain session cookies; sign out explicitly on shared
devices.

If you opened **Account** from a workload or monitoring page, select
**Return to previous page** to continue there in the same workspace and session.
Each workload request requires current active membership and effective policy
grants. Installation-administrator status permits global account and workspace
metadata management; it grants no automatic workload access. Workspace creation
gives its creator an explicit owner membership, but execution still requires
an installation namespace mapping and Kubernetes RBAC. Ask the installation
operator to configure them before running work.

The browser stores the non-secret selected workspace ID and unconfirmed
changes to **Execution controls** in `sessionStorage`. Retained changes are
scoped to the authenticated subject, workspace and source so the same account
can review them after reconnecting. Protected in-memory query and operation state
clears on sign-out, a 401, or an identity/workspace change. A 403 denies the
operation without establishing session expiry. The Console rechecks workspace
membership after a denied workload request. If access to the selected workspace
has been removed, the Console clears the old workspace binding and returns to
**Account**. The user remains signed in and chooses an available workspace
before opening its records. Reload the account page to check for restored access.

Job, Workflow and Function authoring drafts are retained in the current browser
tab for the signed-in session and workspace. This includes Jobs drafted from a
Workflow task. Reload the tab or return to the same workspace to resume them.
Signing out or losing the session clears the drafts. Export unfinished content
if you need it after ending the session. Accepted definition saves and Function
creates retain actor and request identity for reconciliation.

## Check a specific permission

In **Account**, expand **Workspace access and environment** to confirm the
active workspace and your role. Under **Check a permission**, enter the exact
action and resource ARN for the next operation. Select **Check policy grant**.
The result identifies the checked action and resource. After changing either
input, submit another check to see the decision for the new values.

If a workload resource ARN names another workspace you belong to, the
checker identifies that workspace before submitting a request. Select
**Switch to** the named workspace. The checker keeps the action and resource
fields so you can select **Check policy grant** there. If your account has no
membership in the referenced workspace, the checker cannot open it.

A policy grant describes access to the specified target. Opening a shared
Job or Run still checks that operation against the installed service.

If a Job's **Execution controls** shows **Check change permission**, select
it to open the permission check with the server-reported action and resource
for that revision. Select **Check policy grant** to evaluate them using your
account. Once a decision appears, select **Copy permission check** to copy
the workspace ID, action, resource and decision. Share those details and your
username with the workspace administrator when asking them to review access.
Use **Return to previous page** to go back to the Job.

## Finish authoring before a shared-browser handoff

When this browser tab has a local authoring draft, **Account → Sign out** asks
before clearing it. Select **Keep editing** to return to the previous editor
when that editor still belongs to the current workspace and session. If the
dialog offers **Stay signed in**, reopen the editor in its original workspace.
Save or export work you want to keep, then select **Discard drafts and sign out**
when the next person needs the browser. The next account signs in independently
and starts its own drafts. Signing back in starts a new session with its own
local drafts.

## Review and end browser sessions

Expand **Signed-in sessions** under **Account** to review each session's sign-in
and expiration times in UTC. For a session on another workstation, compare its
sign-in time and select **Sign out session**. Check the times again in the
confirmation and select **Confirm sign out**. That session disappears from the
list, and the current browser stays signed in. To end the current session, use
**Sign out this browser**. When the installation confirms sign-out, other open
Console tabs in the same browser session recheck the current login and clear
the previous session's private records. If the installation cannot confirm
their login during that check, those tabs clear the old records and offer to
restore the session. When a successful sign-in in another tab changes the
account, tabs that are already signed in recheck the current browser account
before showing protected records. Use **Check policy grant** again after an
account change to get a decision for the current identity. A separate browser
session remains independent. Sign out before leaving a shared device,
including when the remember option is cleared.

## Invite and manage members

Open **Administration → Accounts** for the current workspace. To manage
another workspace, open **Administration → Workspaces** and choose **Manage
members** in its row. This opens that workspace's member list without switching
the work area. Refreshing the member page retains the workspace shown in its
heading. Both paths require an administrator membership in the selected
workspace.

Reading the workspace member list or installation account list, and changing
access, require password authentication within the preceding 15 minutes. In
**Confirm your password**, enter your password and select **Confirm password**.
If you cancel, select **Confirm password** in the Accounts panel to reopen
the dialog. An open list that prompted for confirmation reloads automatically.
If you were editing a member's access, review the retained selection and select
**Save access** again to apply it. Other writes likewise require an explicit retry.
The confirmation requirement also protects API-key, policy and resource-group
writes made through a browser session. Each request rechecks current account,
membership and policy state, so revocation and role changes affect subsequent
requests.

To add a member, choose the access in **What will they do?**, enter the existing
account's username and select **Add member**. The workspace becomes available
to the account holder without another sign-in. If the account already belongs
to the workspace, use **Change access** or **Enable member** in its row.

Use **Find member** above the workspace member table to filter by login username
or display name. If two members share a display name, compare the login username
shown beneath it before opening the member's access. Select **Clear search** to
see the full list for that workspace again.

| Workspace access | Allowed actions |
|---|---|
| Review runs | View Jobs, Workflows, their runs and recorded results. |
| Run workloads | Review, start and cancel Job and Workflow runs, and read execution logs. |
| Build workloads | Run workloads and create, edit and recover drafts for Job and Workflow definitions. |
| Manage members | Build workloads and manage workspace membership. |

Choose **Custom policies** when a member needs different actions, a narrower
resource scope or permissions for other resources. Custom access requires a
workspace role and one or more explicit policies. Delegation checks the
workspace administrator's effective permissions, including Deny statements and boundaries.
For a group-scoped Check grant, use [the resource group handoff](tasks/manage-access.md#hand-off-a-resource-groups-checks).
The initial administrator and each workspace creator have an explicit
`ConsoleOwnerAccess` grant in their workspace. Existing grants and
invitations retain their original access.

Before lowering a workspace administrator's role or disabling their membership,
verify that another account can manage the workspace. Follow [Hand off workspace
administration](tasks/manage-access.md#hand-off-workspace-administration).

For onboarding by invitation, select **Invite by link**, choose the access and
optionally enter a username to restrict redemption to that username. Select
**Create invitation**. Copy the one-time **Invitation link** and deliver it privately. It expires after
24 hours and applies only to its recorded workspace. A new user creates an
account through the link. An existing user selects **I already have an account**,
signs in and accepts using that account's live session. For a username-bound
invitation, the username must match. An invitation does not replace an existing
password. Expired, consumed and mismatched links are rejected.

In the member table, select **Change access** to replace the workspace role
and policies. Review the new access and select **Save access**. Existing
policy boundaries continue to apply. Select **Disable member** to revoke
workspace access on the next request. To restore it, select **Enable member**
and review the saved role, assigned policies and boundary. If the member
needs a different grant, cancel and use **Change access** while the membership
is disabled. Select **Enable member and restore access** when the saved grant
is ready, then verify **Active** on the same member's row. If the grant has
changed since review, close and refresh before enabling the member again.

Expand **Installation accounts** to manage account status and installation
administrator privileges. To offboard an account, locate its username,
select **Disable account**, review the installation-wide scope and select
**Disable account and revoke sessions**. Verify that the account row shows
**Disabled**. The confirmation revokes existing sessions and blocks new
sign-ins across workspaces. Memberships are retained. Installation account
disablement can suspend the only administrator able to sign in to a workspace.
**Enable account** lets the holder sign in again with the access still recorded
on their memberships. If the Console cannot confirm the result, select **Close
and check status** before attempting the operation again. The final active
installation administrator cannot be disabled or demoted.

### Replace a permission boundary

Use the signed-in workspace administrator's session and confirm the password
as described in [Grant Job authoring access](#grant-job-authoring-access). Use
`GET /api/v1/auth/members?tenant_id=WORKSPACE_ID` to find the member and check
the current policies and boundary. Use `PATCH /api/v1/auth/members/USER_ID`
with `tenant_id` and `boundary_policy_id` set to the workspace ID and the
replacement policy ID. The server checks whether your permissions allow the
resulting grant. The existing role and policy assignment are retained when
you omit `role` and `policy_ids`.

### Grant Job authoring access

For authoring across the workspace, choose **Build workloads** when adding
the account. For an existing member, use **Change access → Build
workloads → Save access**. This replaces the member's current role and
policies.

To add authoring for one Job while preserving other grants, follow the scoped
procedure below. Use an active administrator membership that can delegate
the resulting permissions.

1. In **Administration → Policies**, select the target workspace and create a
   policy if a suitable one does not exist. Policy creation requires
   `policy:Create`. Select **Advanced JSON** and use this document to grant
   Job Apply for a specific definition. Replace `EXECUTION_NAMESPACE` with
   the mapped namespace and `JOB_NAME` with the agreed name of the Job.

   ```json
   {
     "version": "1",
     "statement": [
       {
         "effect": "Allow",
         "action": ["job:Apply"],
         "resource": ["orbitjob:self:*:job/EXECUTION_NAMESPACE/JOB_NAME"]
       }
     ]
   }
   ```

   Record the policy ID. If the author needs to work across the workspace's
   mapped namespaces and has approval for that scope, use
   `orbitjob:self:*:job/*`. See the [access policy reference](reference/access-policies.md)
   for resource patterns.
2. From the installed Console origin, use the signed-in administrator's session
   cookie for the following API calls. Omit the `Authorization` header.
   Call `GET /api/v1/auth/session` and check `recent_auth_until` before
   requesting the member list. If it has elapsed, send
   `POST /api/v1/auth/reauth` with `{"password":"YOUR_PASSWORD"}`. This and
   subsequent writes require `Content-Type: application/json`, the exact
   allowed `Origin` and the session's `csrf_token` in `X-CSRF-Token`.
   Use the CSRF token and password-confirmation expiry from the returned session.
3. Call `GET /api/v1/auth/members?tenant_id=WORKSPACE_ID`. Find the target
   by `user.id` and record the current `policy_ids`, role, status and boundary.
   If the member has no boundary, use an authorized administrator without a
   boundary to preserve that state. An administrator boundary is inherited when
   the resulting grant has no boundary.
4. Check the password-confirmation window again before sending
   `PATCH /api/v1/auth/members/USER_ID` with the body below. If the window
   has elapsed or the API returns HTTP 403 with `recent_auth_required`, confirm
   the password as in step 2. Read the member's grants again before submitting
   the change.

   ```json
   {
     "tenant_id": "WORKSPACE_ID",
     "policy_ids": ["EXISTING_POLICY_ID", "JOB_AUTHOR_POLICY_ID"]
   }
   ```

   Check the member's current policy list just before sending the request.
   Coordinate the change with any other administrator updating that member.
   Include every current policy ID once, plus the author policy ID.
   `policy_ids` replaces the list. Omit `role`, `status` and
   `boundary_policy_id` to retain the member's current values under the
   boundary rule above. The Console's **Change access** action replaces the
   role and policy list with the selection you confirm.
5. After HTTP 204, list the members again to verify policy IDs, role, status
   and boundary. Ask the author to open the same workspace and check the
   intended definition through [the first-job tutorial](tutorials/first-job.md#create-a-job-as-an-author).
   If the operation is denied, check delegation authority, explicit Deny and
   the member's boundary before changing any grant.

## Create an account

Use an installation administrator account with password confirmation within
the preceding 15 minutes.

1. Open **Administration → Accounts** and select **Create account**. Enter
   the username and an optional display name, then select **Create account**.
2. Send the username and password setup link privately to the account holder.
   The link works once and expires after one hour.
3. Have the holder open the link, set a password and sign in at the same Console
   address. Verify **Password set** in the account list. Grant workspace
   membership separately before expecting workload access.

If the link is lost before the holder sets a password, open **Installation
accounts** and find the row marked **Password setup pending**. Select **Create
new password setup link** and deliver it privately. This invalidates the
preceding link. If the recipient opens that link, the Console asks them to
request a replacement from the sender. After the holder sets a password, reopen
the account list and verify **Password set**. On older installations, the
Console can report **Password setup status unavailable**.

The new account has no installation-administrator or workspace privileges.
To make a workspace available, its administrator completes [member assignment](#invite-and-manage-members).
One username and password work across all workspaces assigned to that account.

## Change or reset a password

Under **Account → Change password**, supply the current password and new
password and select **Change password and sign out**. Success revokes every
session for that account, including this browser. Sign in again.

On the sign-in page, select **Forgot password?**. Use **Contact account support**
when the installation supplies that contact. Otherwise, request assistance from
the team that manages the installation. **Copy request details** includes the Console
address and the username entered on the sign-in page, when available. When you
receive a reset link, open it in the browser or paste it under **Use a reset
link**. Set a new password and sign in again.

The installation operator can set Helm `adminapi.console.recoveryContact`, or
`CONSOLE_RECOVERY_CONTACT` outside Helm, to a public HTTPS support page or
single `mailto:` address. The Console displays the contact on the signed-out
password recovery page. The contact leads to an operator-managed process for
verifying the requester and issuing a reset link.

An installation administrator can select **Reset password** from the account's
row in **Administration → Accounts → Installation accounts** after confirming
their own password. To replace a pending setup link, follow [Create an
account](#create-an-account). Copy the link when it appears and deliver it
privately to the account holder. Each link works once and expires after one hour. Issuing
another link invalidates the preceding unused link for that account. When the
holder resets the password, OrbitJob revokes all their sessions.

## Create the first administrator

Helm [initializes the `admin` account](#fresh-helm-installation) when
installing against an unclaimed database. Existing accounts continue to work
after an upgrade. To regain administrator access after losing a password, see
[administrator recovery](#recover-installation-administration). Account support
requires the matching Admin image and migration `0027_personal_accounts.up.sql`.
Direct account provisioning and member assignment require migration
`0030_direct_account_access.up.sql` and the matching Admin image.
[Member access history](tasks/manage-access.md#review-a-members-access-history)
requires migration `0031_workspace_member_access_history.up.sql` and the
matching Admin image.

### Fresh Helm installation

Helm creates the Console account `admin` with a generated password and grants
it ownership of the Default workspace. Use the same Kubernetes context that
you selected for `helm install`. Helm prints the release namespace, Console
URL, loopback port-forward command when configured, and **First sign-in** steps.
Use `helm get notes` to retrieve the instructions again with the release name
and namespace from the installation command:

```sh
helm get notes "$RELEASE_NAME" --kube-context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE"
```

1. Open the printed Console URL. For loopback access, leave the printed
   `kubectl port-forward` command running in a separate terminal.
2. In a private terminal, run the printed `kubectl get secret` command to read
   the password and sign in as `admin`. The command uses the actual release
   namespace and reads only the `password` field of `orbitjob-initial-admin`.
   The installer needs permission to read that Secret.
3. Use **Account → Change password**. Sign in with the new password, then run
   the printed `kubectl delete secret` command to remove the initial credential.

These steps use Helm and kubectl. Editing or deleting the Secret does not
change the account password.

Helm upgrades and installs against an already claimed database use the
database's existing accounts. If you upgraded from a release without personal
accounts and the Console shows **Finish installation setup**, follow the
manual procedure below.

### Manual initialization

Use this procedure for an unclaimed installation after an upgrade or for a
non-Helm deployment. Complete database bootstrap and migrations first, and ensure
the Default workspace is active. Configure the exact Console origin as described
in [HTTPS and local development](#https-and-local-development).

With Helm, use **Manual setup** in the release notes. Use the installation's
Kubernetes context and an identity that can resolve the Admin Deployment and
execute commands in its Pod. For manual Kubernetes deployments, run the
following in a private terminal. `CONSOLE_ORIGIN` is the exact scheme, host and
optional port used to open the Console. `RELEASE_NAMESPACE` is the namespace
containing the Admin Deployment. The Admin container's `ADMIN_DSN` must use the
`orbitjob_admin` database role.

```sh
setup_file=$(mktemp) &&
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" \
    exec deployment/orbitjob-admin-api -c admin-api -- /orbitjob-identity \
    -action setup -origin "$CONSOLE_ORIGIN" > "$setup_file" &&
  printf 'Private setup file: %s\n' "$setup_file"
```

Read the JSON file at the printed path in a private terminal and open its
`url` value. The setup link expires after 15 minutes. Issuing a setup or
recovery link invalidates preceding unused installation links. Remove the
private file after use.

For a deployment outside Kubernetes, run the matching `orbitjob-identity`
binary with the installation's private `ADMIN_DSN`, `-action setup` and
`-origin`. Use `-action recovery -username USERNAME` for recovery. Its
`-expires-in` option accepts a positive duration of up to one hour.

Send the setup link privately to the designated administrator. Open it in a
trusted browser, enter **Username** and an optional **Display name**, then
fill **New password** and **Confirm password**. Select **Create administrator
account**.

Usernames contain 3–64 ASCII letters, digits, dots, hyphens or underscores,
begin with a letter or digit and normalize to lowercase. Passwords require
at least 15 characters and at most 1,024 UTF-8 bytes. The local common-password
blocklist and short repeated patterns are rejected. Use a unique password.

Setup consumes the capability, creates the installation administrator and
grants explicit owner membership in Default in one transaction. The Console
then signs in that account. The installation remains claimed even if account
rows are later removed. Setup does not reopen automatically. New accounts
require an administrator to provision the username or issue a workspace invitation.

The Console removes the link fragment from the address bar and holds its token
in page memory. Reloading or choosing **Discard link** clears that copy. An
unused capability remains valid until expiration or replacement.

## Recover installation administration

If no installation administrator can sign in, open **Administrator recovery**
in the Helm release notes. Use an identity that can execute commands in the
installation's Admin Pod. In the Console, **Forgot password? → Recover
installation access** also explains how to find the notes and open a recovery
link. For a manual Kubernetes deployment, use the same context, namespace and
exact origin described under [Manual initialization](#manual-initialization).
Set `ADMIN_USERNAME` to the administrator username you intend to recover.

```sh
recovery_file=$(mktemp) &&
  kubectl --context "$KUBE_CONTEXT" -n "$RELEASE_NAMESPACE" \
    exec deployment/orbitjob-admin-api -c admin-api -- /orbitjob-identity \
    -action recovery -username "$ADMIN_USERNAME" -origin "$CONSOLE_ORIGIN" > "$recovery_file" &&
  printf 'Private recovery file: %s\n' "$recovery_file"
```

Open the `url` value in the private file within 15 minutes. Enter the same
administrator username and select **Recover administrator account** after
setting the password.

Recovery requires an already claimed installation and active Default workspace.
It can reactivate an existing account, reset its password and restore its
installation-administrator status, or create a replacement account. It grants
explicit owner membership in Default and revokes the recovered account's
existing sessions. Read the saved file in a private terminal and delete it
after using the link.
Legacy API keys do not establish personal-account ownership or reopen setup.

## HTTPS and local development

Production uses `__Host-orbitjob_session` with `HttpOnly`, `Secure`,
`SameSite=Strict`, `Path=/` and no `Domain`. PostgreSQL stores the hash of the
session secret. A separate CSRF token remains in page memory. Cookie-authenticated
writes require an exact allowed `Origin` and `X-CSRF-Token`; login and capability
submission also check Origin. An explicit invalid Bearer header fails without
falling back to the session cookie.

Set `CONSOLE_PUBLIC_ORIGIN`, or Helm `adminapi.console.publicOrigin`, to the
exact public HTTPS origin. If omitted, Admin expects `https://` plus request
Host. Preserve the public Host through a reverse proxy. Forwarded headers do
not select a trusted origin or relax cookie security. Review this setting when
the address changes; rebuilding the frontend is unnecessary.

`CONSOLE_ALLOW_INSECURE_LOCALHOST` defaults to `false`. Explicit HTTP development
uses `true`, or Helm `adminapi.console.allowInsecureLocalhost: true`, and permits
only loopback hosts such as `localhost`, `127.0.0.1` and `::1`. It uses
`orbitjob_session_local` without `Secure`. A node IP or public HTTP address cannot
sign in through that exception. For the frontend development proxy, keep browser
Host and Origin consistent and leave `publicOrigin` empty or set it to the
frontend origin. See [frontend development](local-deployment.md#change-check-and-redeploy).

An HttpOnly cookie still authorizes its holder, and same-origin script execution
can act through it. Serve the Console over HTTPS, preserve its CSP and protect
administrator devices. Password hashes use Argon2id with 64 MiB memory, three
iterations and parallelism one. API keys retain separate bcrypt verification
and automation policies.
