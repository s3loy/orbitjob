import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Button, Flex, Heading, Text, TextArea, TextField } from '@radix-ui/themes';
import { useSession } from './session';
import { ErrorState, Loading } from './components';
import { Facts } from './monitoring-ui';
import { namespaceCatalogKnown, workspaceLabel, workspaceName } from './workspace';
import { WorkspaceReference } from './WorkspaceReference';
import { Network } from 'lucide-react';
import { WorkspacePicker, type WorkspaceLabel } from './WorkspacePicker';
import { isDifferentBrowserAccount, type CapabilityProbe, type Identity } from './api/identity';
import { accountEvents } from './api/accounts';
import { randomUUID } from './uuid';
import { copyText } from './clipboard';
import {
  administrationScopeLocked,
  administrationWorkspaceSwitchLocked,
  rejectAdministrationCredential,
  useAdministrationAuthenticationError,
} from './administration-state';

const workloadPermissionKinds = new Set([
  'job',
  'instance',
  'workflow',
  'function',
  'check',
  'checkrun',
  'sli',
  'slo',
  'slobudget',
  'sloalert',
]);

function workloadPermissionWorkspace(action: string, resource: string) {
  const match = /^orbitjob:([0-9A-HJKMNP-TV-Z]{26}):[^:]*:([^/:]+)\/[^:]+$/.exec(resource.trim());
  if (!match) return undefined;
  const [, workspace, kind] = match;
  const [actionKind, verb, extra] = action.trim().split(':');
  if (
    workloadPermissionKinds.has(kind) &&
    kind === actionKind &&
    extra === undefined &&
    /^[A-Z][A-Za-z]+$/.test(verb ?? '')
  )
    return workspace;
}

function verifyAccountIdentity(identity: Identity, userID?: string) {
  if (isDifferentBrowserAccount(identity, userID)) {
    accountEvents.dispatchEvent(new Event('browser-session-change'));
    throw new Error(
      'The account changed during this check. Verify your account before continuing.',
    );
  }
  return identity;
}

export function ConnectionIdentity({
  onReady,
  permissionProbe,
}: {
  onReady?: () => void;
  permissionProbe?: CapabilityProbe;
}) {
  const session = useSession();
  const accountID = session.account?.user?.id;
  const navigate = useNavigate();
  const location = useLocation();
  const human = session.identity?.subject_type === 'user';
  const directoryFailure = useAdministrationAuthenticationError(session.client);
  const own = session.identity?.tenant_id || '';
  const initial = session.identity?.target_tenant_id || own;
  const [target, setTarget] = useState(initial);
  const [selected, setSelected] = useState<WorkspaceLabel | undefined>(
    initial
      ? {
          id: initial,
          name: session.identity?.tenant_name || 'Current workspace',
          slug: session.identity?.tenant_slug || '',
        }
      : undefined,
  );
  const [selectionError, setSelectionError] = useState<Error>();
  const [selecting, setSelecting] = useState(false);
  const [action, setAction] = useState(permissionProbe?.action ?? '');
  const [resource, setResource] = useState(permissionProbe?.resource ?? '');
  const [probe, setProbe] = useState<{ id: string; target: CapabilityProbe }>();
  const [copiedCheck, setCopiedCheck] = useState<{ id: string; copied: boolean }>();
  const identity = useQuery({
    queryKey: ['identity', session.generation],
    queryFn: async () => verifyAccountIdentity(await session.client!.identity(), accountID),
    enabled: Boolean(session.client && !directoryFailure),
  });
  const selectedWorkspace = identity.data?.target_tenant_id || identity.data?.tenant_id;
  const arnWorkspace = human ? workloadPermissionWorkspace(action, resource) : undefined;
  const workspaceMismatch = arnWorkspace && selectedWorkspace && arnWorkspace !== selectedWorkspace;
  const reviewWorkspace = workspaceMismatch
    ? session.account?.workspaces.find((workspace) => workspace.id === arnWorkspace)
    : undefined;
  const canSwitchForCheck =
    !!session.selectTenant && !!session.account?.user && !!session.account.expires_at;
  async function switchWorkspaceForCheck() {
    const account = session.account;
    if (
      !reviewWorkspace ||
      !session.selectTenant ||
      !account?.user ||
      !account.expires_at ||
      selecting
    )
      return;
    setSelectionError(undefined);
    setSelecting(true);
    try {
      if (session.client && administrationWorkspaceSwitchLocked(session.client))
        throw new Error(
          'Finish pending access changes and save or discard revealed credentials before switching workspaces.',
        );
      navigate('/connection', {
        replace: true,
        state: {
          ...location.state,
          workspacePermissionProbe: {
            workspace: reviewWorkspace.id,
            user: account.user.id,
            expiresAt: account.expires_at,
            probe: { action: action.trim(), resource: resource.trim() },
          },
        },
      });
      await session.selectTenant(reviewWorkspace.id);
    } catch (cause) {
      setSelectionError(cause instanceof Error ? cause : new Error('Could not select workspace.'));
    } finally {
      setSelecting(false);
    }
  }
  const decision = useQuery({
    queryKey: ['identity-probe', session.generation, probe?.id],
    queryFn: async () =>
      verifyAccountIdentity(await session.client!.identity([probe!.target]), accountID),
    enabled: Boolean(session.client && probe && !directoryFailure),
  });
  const result = decision.data?.capabilities.find(
    ({ action, resource }) => action === probe?.target.action && resource === probe.target.resource,
  );
  const checkDetails =
    human && selectedWorkspace && result
      ? JSON.stringify(
          {
            workspace_id: selectedWorkspace,
            action: result.action,
            resource: result.resource,
            decision: result.allowed ? 'allowed' : 'denied',
          },
          null,
          2,
        )
      : undefined;
  if (!session.client) return null;
  if (directoryFailure)
    return (
      <section aria-label={human ? 'Account access' : 'Credential identity'}>
        <ErrorState error={directoryFailure} />
      </section>
    );
  return (
    <section
      className={human ? 'account-access' : 'detail-section'}
      aria-label={human ? 'Account access' : 'Credential identity'}
    >
      {!human && (
        <Heading as="h2" size="3" weight="medium">
          Workspace access
        </Heading>
      )}
      {identity.isPending ? (
        <Loading />
      ) : identity.error ? (
        <ErrorState error={identity.error} retry={() => void identity.refetch()} />
      ) : (
        <>
          {!human && (
            <Facts
              rows={[
                [
                  'Workspace',
                  identity.data.target_tenant_id || identity.data.tenant_id ? (
                    <span className="connection-workspace-name">
                      <strong>{workspaceName(identity.data)}</strong>
                      {identity.data.tenant_slug &&
                        identity.data.tenant_slug.toLowerCase() !==
                          workspaceName(identity.data).toLowerCase() && (
                          <small>{identity.data.tenant_slug}</small>
                        )}
                    </span>
                  ) : (
                    'Choose a workspace below'
                  ),
                ],
                ['Connected key', identity.data.key_name || 'API key'],
                [
                  'Access scope',
                  identity.data.group_id
                    ? 'One resource group'
                    : identity.data.kind === 'platform'
                      ? identity.data.target_tenant_id
                        ? 'Platform access in the selected workspace'
                        : 'Workspace selection required'
                      : 'This workspace',
                ],
              ]}
            />
          )}
          {selectedWorkspace &&
            namespaceCatalogKnown(identity.data) &&
            !identity.data.workload_namespaces.length && (
              <section
                className="connection-environment connection-environment-missing"
                aria-label="Execution environment"
              >
                <Network size={17} />
                <div>
                  <Text as="p" size="2" weight="medium">
                    No execution namespace is connected
                  </Text>
                  <Text as="p" size="2" color="gray">
                    Ask your installation administrator to map a Kubernetes namespace to this
                    workspace. Reload the Console after the mapping is configured.
                  </Text>
                </div>
              </section>
            )}
          {!human && identity.data.group_id && (
            <Text as="p" size="2" color="gray" mb="3">
              This key is limited to a resource group. Functions and monitoring may be available;
              the general Jobs and Runs pages require an ungrouped key.
            </Text>
          )}
          <details className="advanced-details account-access-details">
            <summary>
              {human ? 'Workspace access and environment' : 'Key details and environment'}
            </summary>
            <Facts
              rows={[
                ...(human
                  ? [
                      [
                        'Workspace role',
                        identity.data.membership_role === 'admin'
                          ? 'Administrator'
                          : identity.data.membership_role === 'operator'
                            ? 'Operator'
                            : identity.data.membership_role === 'viewer'
                              ? 'Viewer'
                              : 'No membership',
                      ] as [string, ReactNode],
                    ]
                  : []),
                ...(namespaceCatalogKnown(identity.data) && identity.data.workload_namespaces.length
                  ? [
                      [
                        'Execution namespaces',
                        <span className="account-namespace-list">
                          {identity.data.workload_namespaces.map((namespace) => (
                            <code key={namespace}>{namespace}</code>
                          ))}
                        </span>,
                      ] as [string, ReactNode],
                    ]
                  : []),
                [
                  'Workspace ID',
                  selectedWorkspace ? (
                    <WorkspaceReference label="Workspace ID" value={selectedWorkspace} />
                  ) : (
                    'Not selected'
                  ),
                ],
                ...(identity.data.tenant_slug
                  ? [['Workspace slug', identity.data.tenant_slug] as [string, ReactNode]]
                  : []),
                ...(!human ? [['Key kind', identity.data.kind] as [string, ReactNode]] : []),
                [
                  human ? 'User ID' : 'Key ID',
                  <WorkspaceReference
                    label={human ? 'User ID' : 'Key ID'}
                    value={human ? identity.data.user_id || '' : identity.data.key_id}
                  />,
                ],
                ...(!human
                  ? [
                      [
                        'Key ownership',
                        identity.data.tenant_id ? 'This workspace' : 'The installation',
                      ] as [string, ReactNode],
                    ]
                  : []),
                ...(identity.data.group_id
                  ? [
                      [
                        'Resource group',
                        <WorkspaceReference
                          label="Resource group ID"
                          value={identity.data.group_id}
                        />,
                      ] as [string, ReactNode],
                    ]
                  : []),
                ...(identity.data.boundary_policy_id
                  ? [
                      [
                        'Boundary policy',
                        <WorkspaceReference
                          label="Boundary policy ID"
                          value={identity.data.boundary_policy_id}
                        />,
                      ] as [string, ReactNode],
                    ]
                  : []),
              ]}
            />
            {namespaceCatalogKnown(identity.data) && !!identity.data.workload_namespaces.length && (
              <Text as="p" size="1" color="gray">
                Workload creation checks namespace configuration and access.
              </Text>
            )}
          </details>
          {!human && (
            <section aria-label="Available workspaces">
              <Heading as="h3" size="3" mt="4" mb="2">
                {identity.data.kind === 'platform' ? 'Choose a workspace' : 'Available workspaces'}
              </Heading>
              <Text as="p" size="2" color="gray" mb="3">
                {identity.data.kind === 'platform'
                  ? 'Find a workspace by name or slug, then open it with this key. Each operation still checks its own permissions.'
                  : 'Your workload connection stays in your own workspace. Other visible workspaces can be selected for access management.'}
              </Text>
              <WorkspacePicker
                value={target}
                selected={selected}
                disabled={selecting || !!directoryFailure}
                onChange={(workspace) => {
                  setTarget(workspace.id);
                  setSelected(workspace);
                  setSelectionError(undefined);
                }}
                onAuthenticationError={(error) => {
                  rejectAdministrationCredential(session.client!, error);
                }}
              />
              {identity.data.kind === 'platform' ? (
                <form
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (selecting || directoryFailure || !target.trim()) return;
                    setSelectionError(undefined);
                    if (administrationScopeLocked(session.client!)) {
                      setSelectionError(
                        new Error(
                          'Finish the pending operation, save and discard any revealed key, or reconcile its outcome before changing the connection workspace.',
                        ),
                      );
                      return;
                    }
                    setSelecting(true);
                    try {
                      const verified = await session.selectTenant?.(target.trim());
                      if (verified) onReady?.();
                    } catch (cause) {
                      setSelectionError(
                        cause instanceof Error
                          ? cause
                          : new Error('Unable to select this workspace.'),
                      );
                    } finally {
                      setSelecting(false);
                    }
                  }}
                >
                  <details className="workspace-target-advanced">
                    <summary>Use an exact workspace ID</summary>
                    <TargetTenantField value={target} onChange={setTarget} />
                  </details>
                  <Button
                    mt="3"
                    size="2"
                    color="blue"
                    type="submit"
                    disabled={selecting || !!directoryFailure || !target.trim()}
                  >
                    Open selected workspace
                  </Button>
                  <Text as="p" size="1" color="gray" mt="2">
                    Changing the connection workspace clears loaded records and local drafts. Save
                    any key and reconcile pending operations first.
                  </Text>
                </form>
              ) : target && target !== own && !directoryFailure ? (
                <section className="operation-notice" aria-label="Manage another workspace">
                  <Text as="p" size="2" mb="3">
                    Workloads in {selected?.name || 'this workspace'} require a key issued for that
                    workspace. Managing its access keeps your current workload connection.
                  </Text>
                  <Button type="button" variant="outline" asChild>
                    <Link to={`/administration?panel=keys&workspace=${encodeURIComponent(target)}`}>
                      Manage access
                    </Link>
                  </Button>
                </section>
              ) : null}
              {selectionError && <ErrorState error={selectionError} />}
            </section>
          )}
          {(identity.data.target_tenant_id || identity.data.kind !== 'platform') && (
            <details className="advanced-details" open={permissionProbe ? true : undefined}>
              <summary>Check a permission</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (workspaceMismatch || selecting) return;
                  setProbe({
                    id: randomUUID(),
                    target: { action: action.trim(), resource: resource.trim() },
                  });
                }}
              >
                <Flex gap="3" align="end" wrap="wrap" my="4">
                  <label>
                    <Text as="div" size="1" mb="2">
                      Exact action
                    </Text>
                    <TextField.Root
                      aria-label="Capability action"
                      placeholder="job:Get"
                      value={action}
                      onChange={(e) => {
                        setAction(e.target.value);
                        setProbe(undefined);
                        setSelectionError(undefined);
                      }}
                      required
                    />
                  </label>
                  <label style={{ flex: 1, minWidth: 180 }}>
                    <Text as="div" size="1" mb="2">
                      Exact resource ARN
                    </Text>
                    <TextField.Root
                      aria-label="Capability resource"
                      value={resource}
                      onChange={(e) => {
                        setResource(e.target.value);
                        setProbe(undefined);
                        setSelectionError(undefined);
                      }}
                      required
                    />
                  </label>
                  <Button
                    type="submit"
                    size="2"
                    color="gray"
                    variant="outline"
                    disabled={decision.isFetching || Boolean(workspaceMismatch) || selecting}
                  >
                    Check policy grant
                  </Button>
                </Flex>
                {workspaceMismatch && (
                  <Flex direction="column" align="start" gap="2" mb="3">
                    <Text as="p" size="2" role="status">
                      {reviewWorkspace ? (
                        <>
                          This resource ARN names <strong>{workspaceLabel(reviewWorkspace)}</strong>
                          .{' '}
                          {canSwitchForCheck
                            ? 'Switch workspaces to check it.'
                            : 'Select that workspace to check it.'}
                        </>
                      ) : (
                        'The workspace in this resource ARN is unavailable to your account.'
                      )}
                    </Text>
                    {reviewWorkspace && canSwitchForCheck && (
                      <Button
                        type="button"
                        size="1"
                        variant="outline"
                        disabled={selecting}
                        onClick={() => void switchWorkspaceForCheck()}
                      >
                        Switch to {reviewWorkspace.name}
                      </Button>
                    )}
                    {selectionError && <ErrorState error={selectionError} />}
                  </Flex>
                )}
                {decision.error && <ErrorState error={decision.error} />}
                {decision.isFetching && (
                  <Text as="p" size="1" role="status">
                    Checking policy grant…
                  </Text>
                )}
                {result && (
                  <Flex role="status" direction="column" gap="1" mb="2">
                    <Text as="p" size="2">
                      {result.action}: {result.allowed ? 'Allowed by policy' : 'Denied by policy'}
                    </Text>
                    <Text as="p" size="1" color="gray" style={{ overflowWrap: 'anywhere' }}>
                      Resource <code>{result.resource}</code>
                    </Text>
                  </Flex>
                )}
                {probe && checkDetails && (
                  <Flex direction="column" align="start" gap="2" mb="3">
                    <Button
                      type="button"
                      size="1"
                      variant="outline"
                      onClick={async () =>
                        setCopiedCheck({ id: probe.id, copied: await copyText(checkDetails) })
                      }
                    >
                      Copy permission check
                    </Button>
                    {copiedCheck?.id === probe.id &&
                      (copiedCheck.copied ? (
                        <Text as="p" role="status" size="1">
                          Permission check copied.
                        </Text>
                      ) : (
                        <TextArea
                          aria-label="Permission check details"
                          readOnly
                          value={checkDetails}
                          onFocus={(event) => event.currentTarget.select()}
                        />
                      ))}
                  </Flex>
                )}
                {decision.isSuccess && !result && (
                  <Text as="p" size="2" role="status">
                    No policy decision was returned for this action and resource.
                  </Text>
                )}
                <Text as="p" size="1" color="gray">
                  A grant does not prove that a record exists or passes all endpoint constraints.
                  Each operation still authorizes its exact resource.
                </Text>
              </form>
            </details>
          )}
        </>
      )}
    </section>
  );
}

function TargetTenantField({ value, onChange }: { value: string; onChange(value: string): void }) {
  return (
    <label className="workspace-target-field">
      <Text as="div" size="1" mb="2">
        Workspace ID
      </Text>
      <TextField.Root
        aria-label="Workspace ID"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        pattern="[0-9A-HJKMNP-TV-Z]{26}"
      />
    </label>
  );
}
