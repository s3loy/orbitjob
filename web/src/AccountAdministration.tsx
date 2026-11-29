import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertDialog,
  Button,
  Callout,
  Dialog,
  Flex,
  Heading,
  Text,
  TextField,
} from '@radix-ui/themes';
import { useSession } from './session';
import { ErrorState, Loading } from './components';
import {
  accountEvents,
  requiresRecentAuthentication,
  type AccountUser,
  type Member,
  type OneTimeLink,
} from './api/accounts';
import type { Policy } from './api/administration';
import { APIError } from './api/transport';
import { PolicyDocument } from './AdministrationRecords';
import { MemberAccessHistoryButton } from './MemberAccessHistory';
import { workspaceLabel } from './workspace';
import {
  accessForMember,
  defaultWorkspaceAccess,
  workspaceAccessGrant,
  workspaceAccessLabel,
  WorkspaceAccessFields,
  type WorkspaceAccess,
} from './WorkspaceAccessFields';

function AccountAccessError({ error, retry }: { error: Error; retry?: () => void }) {
  if (!requiresRecentAuthentication(error)) return <ErrorState error={error} retry={retry} />;
  return (
    <Callout.Root color="amber" role="status" mt="3">
      <Flex align="center" gap="3" wrap="wrap">
        <Text weight="medium">Password confirmation required</Text>
        <Button
          type="button"
          size="1"
          variant="soft"
          onClick={() => accountEvents.dispatchEvent(new Event('reauthenticate'))}
        >
          Confirm password
        </Button>
      </Flex>
    </Callout.Root>
  );
}

function memberAccessConflict(error: unknown) {
  return (
    error instanceof APIError && error.status === 409 && error.code === 'member_access_changed'
  );
}

function MemberPolicyDocument({
  policy,
  workspace,
  boundary,
}: {
  policy: Policy;
  workspace: string;
  boundary?: boolean;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger>
        <Button type="button" size="1" variant="soft" color="gray">
          {boundary ? `Policy boundary: ${policy.name}` : policy.name}
        </Button>
      </Dialog.Trigger>
      <Dialog.Content maxWidth="640px">
        <Dialog.Title>{policy.name}</Dialog.Title>
        <Dialog.Description size="2" mb="3">
          {boundary ? 'Permission boundary' : 'Assigned policy'} in {workspace}. Check the exact
          action as the member to confirm their effective access.
        </Dialog.Description>
        <div className="admin-record-document">
          <PolicyDocument policy={policy} />
        </div>
        <Flex justify="end" mt="4">
          <Dialog.Close>
            <Button type="button" variant="outline">
              Close
            </Button>
          </Dialog.Close>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}

function MemberPolicyBindings({
  member,
  policies,
  workspace,
  loading,
  showDocuments = true,
}: {
  member: Member;
  policies: ReadonlyMap<string, Policy>;
  workspace: string;
  loading: boolean;
  showDocuments?: boolean;
}) {
  const assigned = member.policy_ids ?? [];
  const known = assigned.flatMap((id) => {
    const policy = policies.get(id);
    return policy ? [policy] : [];
  });
  const unavailable = assigned.length - known.length;
  const boundary = member.boundary_policy_id && policies.get(member.boundary_policy_id);
  return (
    <>
      {!member.policy_ids && (
        <Text as="p" size="1" color="gray" mt="1">
          Assigned policy details unavailable
        </Text>
      )}
      {assigned.length > 0 && (
        <div>
          <Text as="p" size="1" color="gray" mt="1">
            Assigned policies
          </Text>
          {known.length > 0 && (
            <Flex gap="1" wrap="wrap">
              {known.map((policy) =>
                showDocuments ? (
                  <MemberPolicyDocument key={policy.id} policy={policy} workspace={workspace} />
                ) : (
                  <Text key={policy.id} as="span" size="2">
                    {policy.name}
                  </Text>
                ),
              )}
            </Flex>
          )}
          {unavailable > 0 && (
            <Text as="p" size="1" color="gray">
              {loading
                ? 'Loading policy names…'
                : `${unavailable} ${unavailable === 1 ? 'policy name' : 'policy names'} unavailable`}
            </Text>
          )}
        </div>
      )}
      {boundary && showDocuments ? (
        <Flex mt="1">
          <MemberPolicyDocument policy={boundary} workspace={workspace} boundary />
        </Flex>
      ) : (
        member.boundary_policy_id && (
          <Text as="p" size="1" color="gray" mt="1">
            {boundary ? `Policy boundary: ${boundary.name}` : 'Policy boundary name unavailable'}
          </Text>
        )
      )}
    </>
  );
}

export function AccountAdministration({
  onCreatePolicy,
  targetTenant,
  visible,
}: {
  onCreatePolicy?: () => void;
  targetTenant?: string;
  visible: boolean;
}) {
  const session = useSession();
  const workspace = session.account?.workspaces.find(
    (row) => row.id === (targetTenant || session.targetTenant),
  );
  const administrator = workspace?.role === 'admin';
  const installationAdmin = session.account?.user?.installation_admin;
  const [username, setUsername] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const memberSearchInput = useRef<HTMLInputElement>(null);
  const [inviteByLink, setInviteByLink] = useState(false);
  const [access, setAccess] = useState(defaultWorkspaceAccess);
  const [editing, setEditing] = useState<{
    member: Member;
    access: WorkspaceAccess;
    stale?: boolean;
  }>();
  const [enablingMember, setEnablingMember] = useState<Member>();
  const enableOpener = useRef<HTMLButtonElement>(null);
  const [installationAccountsOpen, setInstallationAccountsOpen] = useState(false);
  const [disablingAccount, setDisablingAccount] = useState<AccountUser>();
  const disableOpener = useRef<HTMLButtonElement>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ error: Error; recentAuthUntil?: string }>();
  const recentAuthUntil = session.account?.recent_auth_until;
  const confirmedAfterFailure =
    failure &&
    requiresRecentAuthentication(failure.error) &&
    recentAuthUntil &&
    recentAuthUntil !== failure.recentAuthUntil;
  const error = confirmedAfterFailure ? undefined : failure?.error;
  const enableConflict = !!enablingMember && memberAccessConflict(error);
  const enableUnconfirmed =
    !!enablingMember && error instanceof APIError && (error.status === 0 || error.status >= 500);
  const disableUnconfirmed =
    disablingAccount && error instanceof APIError && (error.status === 0 || error.status >= 500);
  const [notice, setNotice] = useState('');
  const [newAccount, setNewAccount] = useState<{ username: string; name: string }>();
  const [revealed, setRevealed] = useState<{
    kind: 'invite' | 'reset' | 'password-setup';
    value: OneTimeLink;
    username?: string;
  }>();
  const [copyStatus, setCopyStatus] = useState('');
  const members = useQuery({
    queryKey: ['account-directory', session.generation, 'members', workspace?.id],
    queryFn: () => session.accounts!.members(workspace!.id),
    enabled: visible && !!session.accounts && administrator,
  });
  const memberRows = members.data?.items ?? [];
  const memberSearchTerm = memberSearch.trim().toLowerCase();
  const visibleMembers = memberSearchTerm
    ? memberRows.filter(({ user }) =>
        [user.username, user.display_name].some((name) =>
          name?.toLowerCase().includes(memberSearchTerm),
        ),
      )
    : memberRows;
  const users = useQuery({
    queryKey: ['account-directory', session.generation, 'users'],
    queryFn: () => session.accounts!.users(),
    enabled: visible && !!session.accounts && !!installationAdmin && installationAccountsOpen,
  });
  const policies = useQuery({
    queryKey: ['administration', session.generation, 'policy-options', workspace?.id],
    queryFn: () => session.client!.adminPolicies(workspace!.id),
    enabled:
      visible &&
      !!session.client &&
      administrator &&
      (access.choice === 'custom' ||
        editing?.access.choice === 'custom' ||
        memberRows.some((member) => member.policy_ids?.length || member.boundary_policy_id)),
    retry: false,
  });
  if (!session.accounts || !session.account?.authenticated) return null;
  async function perform(work: () => Promise<unknown>, changingAccess = false) {
    if (pending || revealed) return;
    setPending(true);
    setFailure(undefined);
    setNotice('');
    try {
      await work();
      await Promise.all([
        ...(administrator ? [members.refetch()] : []),
        ...(installationAdmin && installationAccountsOpen ? [users.refetch()] : []),
      ]);
    } catch (cause) {
      if (changingAccess && memberAccessConflict(cause)) {
        setEditing((current) => current && { ...current, stale: true });
      }
      const error =
        changingAccess &&
        cause instanceof APIError &&
        cause.status === 403 &&
        cause.code.toLowerCase() === 'forbidden'
          ? new APIError(
              'Your workspace access cannot grant this selection. Choose narrower access or use an administrator account that holds these permissions.',
              cause.status,
              cause.code,
              cause.trace,
              cause.retryAfter,
            )
          : cause instanceof Error
            ? cause
            : new Error('Could not update account access.');
      setFailure({ error, recentAuthUntil });
    } finally {
      setPending(false);
    }
  }
  async function loadCurrentAccess(memberID: string) {
    if (pending) return;
    setPending(true);
    setFailure(undefined);
    try {
      const { data } = await members.refetch({ throwOnError: true });
      const current = data?.items.find((row) => row.user.id === memberID);
      if (!current) throw new Error('This account is no longer listed in the workspace.');
      setEditing({ member: current, access: accessForMember(current) });
    } catch (cause) {
      setFailure({
        error: cause instanceof Error ? cause : new Error('Could not load current member access.'),
        recentAuthUntil,
      });
    } finally {
      setPending(false);
    }
  }
  const locked = pending || !!revealed;
  const memberGrant = editing && workspaceAccessGrant(editing.access);
  const memberAccessChanged =
    !!editing &&
    !!memberGrant?.policy_ids.length &&
    (memberGrant.role !== editing.member.role ||
      memberGrant.policy_ids.length !== editing.member.policy_ids?.length ||
      memberGrant.policy_ids.some((id) => !editing.member.policy_ids?.includes(id)));
  const policyOptions = {
    policies: policies.data ?? [],
    unavailable: !!policies.error,
    loading: policies.isPending,
    onRetry: () => void policies.refetch(),
  };
  const memberPolicies = new Map(
    (policies.error ? [] : (policies.data ?? [])).map((policy) => [policy.id, policy]),
  );
  const link = revealed
    ? `${location.origin}/console/connection#${revealed.kind}=${encodeURIComponent(revealed.value.token)}`
    : '';
  return (
    <section className="account-administration" aria-label="Account administration">
      <Flex align="center" justify="between" gap="3" wrap="wrap">
        <Heading as="h2" size="3">
          Accounts and members
        </Heading>
        {installationAdmin && (
          <Button
            size="2"
            disabled={locked}
            onClick={() => {
              setFailure(undefined);
              setNewAccount({ username: '', name: '' });
            }}
          >
            Create account
          </Button>
        )}
      </Flex>
      {targetTenant && !workspace && (
        <Text as="p" size="2" mt="2">
          You do not have an active membership in this workspace. Choose a workspace from
          Workspaces.
        </Text>
      )}
      {error && !editing && !newAccount && !disablingAccount && !enablingMember && (
        <AccountAccessError error={error} />
      )}
      {notice && (
        <Text as="p" role="status" size="2" mt="2">
          {notice}
        </Text>
      )}
      {revealed && (
        <section className="operation-notice" aria-label="One-time account link">
          <Heading as="h3" size="3">
            {revealed.kind === 'password-setup'
              ? `Password setup for ${revealed.username}`
              : revealed.kind === 'invite'
                ? 'Invitation link'
                : 'Password reset link'}
          </Heading>
          <Text as="p" size="2" mt="2">
            {revealed.kind === 'password-setup'
              ? `Send the username ${revealed.username} and this link privately. The recipient uses it to set their password.`
              : 'Copy this link and share it privately.'}{' '}
            It is displayed once and expires {new Date(revealed.value.expires_at).toLocaleString()}.
          </Text>
          <TextField.Root aria-label="One-time account link" value={link} readOnly mt="3" />
          <Flex gap="3" mt="3" wrap="wrap">
            <Button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopyStatus('Link copied.');
                } catch {
                  setCopyStatus('Select and copy the link above.');
                }
              }}
            >
              Copy link
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRevealed(undefined);
                setCopyStatus('');
              }}
            >
              Discard link
            </Button>
          </Flex>
          {copyStatus && (
            <Text as="p" size="1" role="status" mt="2">
              {copyStatus}
            </Text>
          )}
        </section>
      )}
      {workspace && (
        <>
          <Heading as="h3" size="3" mt="4">
            Members of {workspace.name}
          </Heading>
          {workspace.slug && (
            <Text as="p" size="2" color="gray" mt="1" mb="2">
              Workspace slug <code>{workspace.slug}</code>
            </Text>
          )}
          {!administrator ? (
            <Text as="p" size="2" mt="2">
              Workspace administrators manage member access.
            </Text>
          ) : (
            <>
              <form
                className="account-invite-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const grant = workspaceAccessGrant(access);
                  const targetUsername = username.trim();
                  if (!grant.policy_ids.length || (!inviteByLink && !targetUsername)) return;
                  void perform(async () => {
                    if (inviteByLink) {
                      const value = await session.accounts!.invite(
                        workspace.id,
                        grant.role,
                        targetUsername || undefined,
                        grant.policy_ids,
                      );
                      setRevealed({ kind: 'invite', value });
                    } else {
                      const member = await session.accounts!.addMember(
                        workspace.id,
                        grant.role,
                        targetUsername,
                        grant.policy_ids,
                      );
                      setNotice(
                        `${member.user.username} now has access to ${workspaceLabel(workspace)}.`,
                      );
                    }
                    setUsername('');
                  }, true);
                }}
              >
                <WorkspaceAccessFields
                  {...policyOptions}
                  label="What will they do?"
                  access={access}
                  disabled={locked}
                  onChange={setAccess}
                  onCreatePolicy={onCreatePolicy}
                />
                <label className="form-field">
                  {inviteByLink ? 'Username (optional)' : 'Username'}
                  <TextField.Root
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    disabled={locked}
                    required={!inviteByLink}
                    autoComplete="off"
                    placeholder={
                      inviteByLink
                        ? 'The username they will sign in with'
                        : 'Existing account username'
                    }
                  />
                </label>
                <Flex align="center" gap="3" wrap="wrap">
                  <Button
                    type="submit"
                    disabled={
                      locked ||
                      !workspaceAccessGrant(access).policy_ids.length ||
                      (!inviteByLink && !username.trim())
                    }
                  >
                    {inviteByLink ? 'Create invitation' : 'Add member'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={locked}
                    onClick={() => {
                      setFailure(undefined);
                      setInviteByLink(!inviteByLink);
                    }}
                  >
                    {inviteByLink ? 'Add an existing account' : 'Invite by link'}
                  </Button>
                </Flex>
              </form>
              {members.isPending ? (
                <Loading />
              ) : members.error ? (
                <AccountAccessError error={members.error} retry={() => void members.refetch()} />
              ) : (
                <div className="account-table-wrap">
                  {memberRows.length > 0 && (
                    <Flex direction="column" gap="2" align="start" mb="3">
                      <label className="form-field">
                        Find member
                        <TextField.Root
                          ref={memberSearchInput}
                          type="search"
                          size="2"
                          autoComplete="off"
                          placeholder="Username or display name"
                          value={memberSearch}
                          onChange={(event) => setMemberSearch(event.target.value)}
                        />
                      </label>
                      {memberSearchTerm && (
                        <Flex align="center" gap="3">
                          <Text as="p" size="2" color="gray" role="status">
                            {visibleMembers.length === 0
                              ? 'No members match this search.'
                              : `Showing ${visibleMembers.length} of ${memberRows.length} members`}
                          </Text>
                          <Button
                            type="button"
                            size="1"
                            variant="ghost"
                            onClick={() => {
                              setMemberSearch('');
                              memberSearchInput.current?.focus();
                            }}
                          >
                            Clear search
                          </Button>
                        </Flex>
                      )}
                    </Flex>
                  )}
                  <table className="account-table">
                    <thead>
                      <tr>
                        <th>Member</th>
                        <th>Workspace access</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleMembers.map((row) => (
                        <tr key={row.user.id}>
                          <td>
                            {row.user.display_name || row.user.username}
                            {row.user.display_name &&
                              row.user.display_name !== row.user.username && (
                                <Text as="p" size="1" color="gray">
                                  {row.user.username}
                                </Text>
                              )}
                          </td>
                          <td>
                            {workspaceAccessLabel(accessForMember(row))}
                            <MemberPolicyBindings
                              member={row}
                              policies={memberPolicies}
                              workspace={workspaceLabel(workspace)}
                              loading={policies.isLoading}
                            />
                          </td>
                          <td>
                            {row.status === 'active'
                              ? 'Active'
                              : row.status === 'disabled'
                                ? 'Disabled'
                                : row.status}
                          </td>
                          <td>
                            <Flex gap="2" wrap="wrap">
                              <Button
                                size="1"
                                variant="outline"
                                aria-label={`Change access for ${row.user.username}`}
                                disabled={locked}
                                onClick={() => {
                                  setFailure(undefined);
                                  setEditing({ member: row, access: accessForMember(row) });
                                }}
                              >
                                Change access
                              </Button>
                              {visible && (
                                <MemberAccessHistoryButton
                                  key={workspace.id}
                                  workspace={workspace}
                                  member={row.user}
                                  disabled={locked}
                                />
                              )}
                              <Button
                                size="1"
                                variant="outline"
                                disabled={locked}
                                onClick={(event) => {
                                  if (row.status !== 'active') {
                                    enableOpener.current = event.currentTarget;
                                    setFailure(undefined);
                                    setEnablingMember(row);
                                  } else {
                                    void perform(() =>
                                      session.accounts!.updateMember(row.user.id, workspace!.id, {
                                        status: 'disabled',
                                      }),
                                    );
                                  }
                                }}
                              >
                                {row.status === 'active' ? 'Disable member' : 'Enable member'}
                              </Button>
                            </Flex>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
      {installationAdmin && (
        <details
          className="advanced-details installation-accounts"
          onToggle={(event) => setInstallationAccountsOpen(event.currentTarget.open)}
        >
          <summary>Installation accounts</summary>
          <Text as="p" size="2" color="gray" mt="2">
            Disabling an account revokes its sessions. The final active installation administrator
            cannot be disabled or demoted.
          </Text>
          {installationAccountsOpen &&
            (users.isPending ? (
              <Loading />
            ) : users.error ? (
              <AccountAccessError error={users.error} retry={() => void users.refetch()} />
            ) : (
              <div className="account-table-wrap">
                <table className="account-table">
                  <thead>
                    <tr>
                      <th>Account</th>
                      <th>Installation administrator</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.data?.items.map((row) => (
                      <tr key={row.id}>
                        <td>
                          {row.display_name || row.username}
                          {row.display_name && row.display_name !== row.username && (
                            <Text as="p" size="1" color="gray">
                              {row.username}
                            </Text>
                          )}
                        </td>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`Installation administrator for ${row.username}`}
                            checked={row.installation_admin}
                            disabled={locked}
                            onChange={(event) =>
                              void perform(() =>
                                session.accounts!.updateUser(row.id, {
                                  installation_admin: event.target.checked,
                                }),
                              )
                            }
                          />
                        </td>
                        <td>
                          {row.status === 'active'
                            ? 'Active'
                            : row.status === 'disabled'
                              ? 'Disabled'
                              : row.status}
                          {row.status === 'active' && (
                            <Text as="p" size="1" color="gray">
                              {row.password_setup_pending === true
                                ? 'Password setup pending'
                                : row.password_setup_pending === false
                                  ? 'Password set'
                                  : 'Password setup status unavailable'}
                            </Text>
                          )}
                        </td>
                        <td>
                          <Flex gap="2" wrap="wrap">
                            <Button
                              size="1"
                              variant="outline"
                              disabled={locked || users.isFetching}
                              onClick={(event) => {
                                if (row.status === 'active') {
                                  disableOpener.current = event.currentTarget;
                                  setFailure(undefined);
                                  setDisablingAccount(row);
                                } else {
                                  void perform(() =>
                                    session.accounts!.updateUser(row.id, { status: 'active' }),
                                  );
                                }
                              }}
                            >
                              {row.status === 'active' ? 'Disable account' : 'Enable account'}
                            </Button>
                            <Button
                              size="1"
                              variant="outline"
                              aria-label={`${row.password_setup_pending ? 'Create new password setup link' : 'Reset password'} for ${row.username}`}
                              disabled={locked || row.status !== 'active'}
                              onClick={() =>
                                void perform(async () => {
                                  const value = await session.accounts!.resetUser(row.id);
                                  setRevealed(
                                    value.password_setup_pending
                                      ? { kind: 'password-setup', value, username: row.username }
                                      : { kind: 'reset', value },
                                  );
                                })
                              }
                            >
                              {row.password_setup_pending
                                ? 'Create new password setup link'
                                : 'Reset password'}
                            </Button>
                          </Flex>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
        </details>
      )}
      {enablingMember && workspace && administrator && (
        <AlertDialog.Root
          open
          onOpenChange={(open) => {
            if (!open && !pending) {
              setEnablingMember(undefined);
              setFailure(undefined);
              if (enableConflict || enableUnconfirmed) void members.refetch();
            }
          }}
        >
          <AlertDialog.Content
            maxWidth="500px"
            onCloseAutoFocus={(event) => {
              if (enableOpener.current?.isConnected) {
                event.preventDefault();
                enableOpener.current.focus();
              }
            }}
          >
            <AlertDialog.Title>Enable workspace member?</AlertDialog.Title>
            <AlertDialog.Description>
              This restores <strong>{enablingMember.user.username}</strong>'s saved access to{' '}
              <strong>{workspaceLabel(workspace)}</strong>. To change the grant first, cancel and
              select <strong>Change access</strong>.
            </AlertDialog.Description>
            <Text as="p" size="2" mt="3">
              Workspace role <strong>{enablingMember.role}</strong>
            </Text>
            <MemberPolicyBindings
              member={enablingMember}
              policies={memberPolicies}
              workspace={workspaceLabel(workspace)}
              loading={policies.isLoading}
              showDocuments={false}
            />
            {enablingMember.policy_ids?.length === 0 && (
              <Text as="p" size="1" color="gray" mt="1">
                No assigned policies
              </Text>
            )}
            {!enablingMember.boundary_policy_id && (
              <Text as="p" size="1" color="gray" mt="1">
                No permission boundary recorded
              </Text>
            )}
            {enableConflict || enableUnconfirmed ? (
              <Callout.Root color="amber" role="alert" mt="3">
                <Callout.Text>
                  {enableConflict
                    ? 'The saved access changed before confirmation. Review the current workspace access before enabling this member.'
                    : 'The server could not confirm this change. Check the member’s status before trying again.'}
                </Callout.Text>
              </Callout.Root>
            ) : error ? (
              <AccountAccessError error={error} />
            ) : null}
            <Flex justify="end" gap="3" mt="4">
              <AlertDialog.Cancel>
                <Button variant="outline" disabled={pending}>
                  {enableConflict || enableUnconfirmed ? 'Close and refresh' : 'Cancel'}
                </Button>
              </AlertDialog.Cancel>
              <Button
                disabled={locked || enableConflict || enableUnconfirmed}
                onClick={() =>
                  void perform(async () => {
                    await session.accounts!.updateMember(
                      enablingMember.user.id,
                      workspace.id,
                      { status: 'active' },
                      enablingMember,
                    );
                    enableOpener.current = null;
                    setEnablingMember(undefined);
                  })
                }
              >
                {pending ? 'Enabling member…' : 'Enable member and restore access'}
              </Button>
            </Flex>
          </AlertDialog.Content>
        </AlertDialog.Root>
      )}
      {disablingAccount && installationAdmin && (
        <AlertDialog.Root
          open
          onOpenChange={(open) => {
            if (!open && !pending) {
              setDisablingAccount(undefined);
              setFailure(undefined);
              if (disableUnconfirmed) void users.refetch();
            }
          }}
        >
          <AlertDialog.Content
            maxWidth="500px"
            onCloseAutoFocus={(event) => {
              if (disableOpener.current?.isConnected) {
                event.preventDefault();
                disableOpener.current.focus();
              }
            }}
          >
            <AlertDialog.Title>Disable installation account?</AlertDialog.Title>
            <AlertDialog.Description>
              Disabling <strong>{disablingAccount.username}</strong> revokes every current session
              and blocks new sign-ins across the installation until the account is enabled again.
              Its workspace memberships are retained.
            </AlertDialog.Description>
            {disableUnconfirmed ? (
              <Callout.Root color="amber" role="alert" mt="3">
                <Callout.Text>
                  The Console could not confirm the account status. Close this dialog to reload the
                  installation account list and check its status before retrying.
                </Callout.Text>
              </Callout.Root>
            ) : error ? (
              <AccountAccessError error={error} />
            ) : null}
            <Flex justify="end" gap="3" mt="4">
              <AlertDialog.Cancel>
                <Button variant="outline" disabled={pending}>
                  {disableUnconfirmed ? 'Close and check status' : 'Cancel'}
                </Button>
              </AlertDialog.Cancel>
              <Button
                color="red"
                disabled={locked || !!disableUnconfirmed}
                onClick={() =>
                  void perform(async () => {
                    await session.accounts!.updateUser(disablingAccount.id, { status: 'disabled' });
                    disableOpener.current = null;
                    setDisablingAccount(undefined);
                    setNotice(
                      `${disablingAccount.username} was disabled and its sessions were revoked.`,
                    );
                  })
                }
              >
                {pending ? 'Disabling account…' : 'Disable account and revoke sessions'}
              </Button>
            </Flex>
          </AlertDialog.Content>
        </AlertDialog.Root>
      )}
      {newAccount && installationAdmin && (
        <Dialog.Root
          open
          onOpenChange={(open) => {
            if (!open && !pending) {
              setFailure(undefined);
              setNewAccount(undefined);
            }
          }}
        >
          <Dialog.Content maxWidth="440px" aria-label="Create account">
            <Dialog.Title>Create account</Dialog.Title>
            <Dialog.Description size="2" mb="3">
              The account holder chooses their password through a one-time link. Assign workspace
              access separately.
            </Dialog.Description>
            <form
              className="account-invite-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (!newAccount.username.trim()) return;
                void perform(async () => {
                  const result = await session.accounts!.provisionUser(
                    newAccount.username.trim(),
                    newAccount.name.trim(),
                  );
                  setRevealed({
                    kind: 'password-setup',
                    value: result.password_setup,
                    username: result.user.username,
                  });
                  if (workspace && administrator) {
                    setUsername(result.user.username);
                    setInviteByLink(false);
                  }
                  setNewAccount(undefined);
                });
              }}
            >
              <label className="form-field">
                Username
                <TextField.Root
                  required
                  autoComplete="off"
                  aria-describedby="account-username-format"
                  disabled={locked}
                  value={newAccount.username}
                  onChange={(event) =>
                    setNewAccount({ ...newAccount, username: event.target.value })
                  }
                />
              </label>
              <Text id="account-username-format" size="1" color="gray">
                Use 3 to 64 letters, digits, dots, hyphens or underscores. Start with a letter or
                digit.
              </Text>
              <label className="form-field">
                Display name (optional)
                <TextField.Root
                  autoComplete="off"
                  disabled={locked}
                  value={newAccount.name}
                  onChange={(event) => setNewAccount({ ...newAccount, name: event.target.value })}
                />
              </label>
              {error && <AccountAccessError error={error} />}
              <Flex justify="end" gap="3">
                <Dialog.Close>
                  <Button type="button" variant="outline" disabled={pending}>
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={locked || !newAccount.username.trim()}>
                  Create account
                </Button>
              </Flex>
            </form>
          </Dialog.Content>
        </Dialog.Root>
      )}
      {editing && workspace && (
        <Dialog.Root
          open
          onOpenChange={(open) => {
            if (!open && !pending) {
              setEditing(undefined);
              setFailure(undefined);
            }
          }}
        >
          <Dialog.Content maxWidth="540px">
            <Dialog.Title>Change {editing.member.user.username}’s access</Dialog.Title>
            <Dialog.Description>
              This replaces their role and policies in {workspaceLabel(workspace)}. Existing policy
              boundaries still apply.
            </Dialog.Description>
            <form
              className="account-invite-form"
              onSubmit={(event) => {
                event.preventDefault();
                if (editing.stale || !memberAccessChanged || !memberGrant) return;
                void perform(async () => {
                  await session.accounts!.updateMember(
                    editing.member.user.id,
                    workspace.id,
                    memberGrant,
                    editing.member,
                  );
                  setEditing(undefined);
                }, true);
              }}
            >
              <WorkspaceAccessFields
                {...policyOptions}
                label="Workspace access"
                access={editing.access}
                disabled={locked || !!editing.stale}
                onChange={(value) => setEditing({ ...editing, access: value })}
              />
              {editing.stale && (
                <Callout.Root color="amber" role="alert" mt="3">
                  <Callout.Text>
                    Member access changed since you opened this form. Your draft is still shown.
                    Load the current access, then review and reapply your edit.
                  </Callout.Text>
                  <Button
                    type="button"
                    size="1"
                    variant="soft"
                    disabled={locked}
                    onClick={() => void loadCurrentAccess(editing.member.user.id)}
                  >
                    Load current access
                  </Button>
                </Callout.Root>
              )}
              {error && !memberAccessConflict(error) && <AccountAccessError error={error} />}
              <Flex justify="end" gap="3" mt="3">
                <Dialog.Close>
                  <Button type="button" variant="outline" disabled={pending}>
                    Cancel
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={locked || editing.stale || !memberAccessChanged}>
                  Save access
                </Button>
              </Flex>
            </form>
          </Dialog.Content>
        </Dialog.Root>
      )}
    </section>
  );
}
