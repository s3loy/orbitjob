import { useState } from 'react';
import { Button, Callout, Dialog, Flex, Table, Text, TextField } from '@radix-ui/themes';
import { Link } from 'react-router-dom';
import type { AdministrationClient, Tenant, Key, Group, Policy } from './api/administration';
import { APIError } from './api/transport';
import { RecordIdentity } from './AdministrationActivity';
import { policySummary } from './administration-policy';
import type { Panel } from './AdministrationPanel';
import { ErrorState } from './components';
type Row = Tenant | Key | Group | Policy;
export type ConfirmationTarget = { id: string; name: string; keyPrefix?: string };

export function PolicyDocument({ policy }: { policy: Policy }) {
  return (
    <>
      {policy.description && <p>{policy.description}</p>}
      <pre tabIndex={0} aria-label="Saved policy JSON">
        {JSON.stringify(policy.document, null, 2)}
      </pre>
    </>
  );
}

function APIKeyAccessView({
  keyRecord,
  policies,
  groups,
}: {
  keyRecord: Key;
  policies: ReadonlyMap<string, Policy>;
  groups: ReadonlyMap<string, Group>;
}) {
  const access = keyRecord.access;
  if (!access) {
    return (
      <Text as="p" size="1" color="gray">
        Saved access details unavailable
      </Text>
    );
  }
  const name = keyRecord.name || 'Unnamed key';
  function reference(id: string) {
    const policy = policies.get(id);
    return policy ? (
      <details className="admin-record-document">
        <summary>{policy.name}</summary>
        <PolicyDocument policy={policy} />
      </details>
    ) : (
      <Text as="p" size="2" color="gray">
        Policy name unavailable
      </Text>
    );
  }
  return (
    <Dialog.Root>
      <Dialog.Trigger>
        <Button type="button" size="1" variant="outline" aria-label={`Review access for ${name}`}>
          Review access
        </Button>
      </Dialog.Trigger>
      <Dialog.Content maxWidth="640px">
        <Dialog.Title>Access for {name}</Dialog.Title>
        <Dialog.Description size="2" mb="3">
          Saved policy bindings and restrictions for this workspace key.
        </Dialog.Description>
        <Flex direction="column" gap="3">
          <div>
            <Text as="p" size="2" weight="medium">
              Attached policies
            </Text>
            {access.policy_ids.length ? (
              access.policy_ids.map((id) => <div key={id}>{reference(id)}</div>)
            ) : (
              <Text as="p" size="2">
                No attached policies
              </Text>
            )}
          </div>
          <div>
            <Text as="p" size="2" weight="medium">
              Permission boundary
            </Text>
            {access.boundary_policy_id ? (
              reference(access.boundary_policy_id)
            ) : (
              <Text as="p" size="2">
                No permission boundary
              </Text>
            )}
          </div>
          <div>
            <Text as="p" size="2" weight="medium">
              Resource group
            </Text>
            <Text as="p" size="2">
              {access.resource_group_id
                ? (groups.get(access.resource_group_id)?.name ?? 'Resource group name unavailable')
                : 'No resource group'}
            </Text>
          </div>
        </Flex>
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

export function AdministrationRecords({
  panel,
  rows,
  disabled,
  keyActionsDisabled,
  policyDeleteAllowed = true,
  keyManagementAllowed = true,
  onConfirm,
  onRename,
  onWorkspace,
  canPrepareWorkspace,
  onPrepareWorkspace,
  onMembers,
  groupLinkWorkspace,
  keyPolicies = [],
  keyGroups = [],
  workspaceSearch = '',
}: {
  panel: Panel;
  rows: Row[];
  disabled: boolean;
  keyActionsDisabled: boolean;
  policyDeleteAllowed?: boolean;
  keyManagementAllowed?: boolean;
  onConfirm(target: ConfirmationTarget, opener: HTMLButtonElement): void;
  onRename(key: Key, opener: HTMLButtonElement): void;
  onWorkspace?(workspace: Tenant): void;
  canPrepareWorkspace?(workspace: Tenant): boolean;
  onPrepareWorkspace?(workspace: Tenant): void;
  onMembers?(workspace: Tenant): void;
  groupLinkWorkspace?: string;
  keyPolicies?: Policy[];
  keyGroups?: Group[];
  workspaceSearch?: string;
}) {
  const policies = new Map(keyPolicies.map((policy) => [policy.id, policy]));
  const groups = new Map(keyGroups.map((group) => [group.id, group]));
  return (
    <div className="table-scroll admin-record-table">
      <Table.Root size="1">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeaderCell>
              {panel === 'keys' ? 'Key name' : 'Name'}
            </Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>
              {panel === 'policies' ? 'Access' : panel === 'groups' ? 'Slug' : 'Status'}
            </Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Actions</Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {rows.length ? (
            rows.map((row) => {
              const key = 'key_prefix' in row ? row : undefined;
              const name = key ? key.name || 'Unnamed key' : 'name' in row ? row.name : '';
              return (
                <Table.Row key={row.id}>
                  <Table.RowHeaderCell>
                    <strong>{name}</strong>
                    {key && (
                      <Text as="p" size="1" color="gray" className="admin-key-prefix">
                        {key.key_prefix}
                      </Text>
                    )}
                    {'status' in row && row.slug.toLowerCase() !== row.name.toLowerCase() && (
                      <Text as="p" size="1" color="gray">
                        {row.slug}
                      </Text>
                    )}
                  </Table.RowHeaderCell>
                  <Table.Cell>
                    {'status' in row ? (
                      row.status === 'active' ? (
                        'Active'
                      ) : row.status === 'suspended' ? (
                        'Suspended'
                      ) : (
                        row.status
                      )
                    ) : 'platform' in row ? (
                      <>
                        <Text as="p" size="2">
                          {row.platform ? 'Built-in policy' : 'Workspace policy'}
                        </Text>
                        <Text as="p" size="1" color="gray">
                          {policySummary(row.document)}
                        </Text>
                      </>
                    ) : key ? (
                      key.revoked_at ? (
                        'Revoked'
                      ) : (
                        'Active'
                      )
                    ) : 'slug' in row ? (
                      row.slug
                    ) : (
                      'Active'
                    )}
                  </Table.Cell>
                  <Table.Cell>
                    <div className="admin-record-actions">
                      {key && (
                        <APIKeyAccessView keyRecord={key} policies={policies} groups={groups} />
                      )}
                      {'status' in row && canPrepareWorkspace?.(row) && (
                        <>
                          <Button
                            type="button"
                            variant="outline"
                            size="1"
                            disabled={disabled}
                            onClick={() => onMembers?.(row)}
                          >
                            Manage members
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="1"
                            disabled={disabled}
                            onClick={() => onPrepareWorkspace?.(row)}
                          >
                            Execution setup
                          </Button>
                        </>
                      )}
                      {'status' in row && onWorkspace && (
                        <Button
                          type="button"
                          variant="outline"
                          size="1"
                          disabled={disabled}
                          onClick={() => onWorkspace(row)}
                        >
                          Manage API access
                        </Button>
                      )}
                      {key && (
                        <>
                          {!key.revoked_at && (
                            <Button
                              type="button"
                              variant="outline"
                              size="1"
                              disabled={disabled || !keyManagementAllowed}
                              onClick={(event) => onRename(key, event.currentTarget)}
                            >
                              Rename
                            </Button>
                          )}
                          {!key.revoked_at && (
                            <Button
                              type="button"
                              color="red"
                              variant="outline"
                              size="1"
                              disabled={keyActionsDisabled || !keyManagementAllowed}
                              onClick={(event) =>
                                onConfirm(
                                  { id: key.id, name, keyPrefix: key.key_prefix },
                                  event.currentTarget,
                                )
                              }
                            >
                              Revoke
                            </Button>
                          )}
                        </>
                      )}
                      {key && !key.revoked_at && !keyManagementAllowed && (
                        <Text as="p" size="1" color="gray">
                          Select a workspace where your account has API key management access.
                        </Text>
                      )}
                      {'platform' in row && (
                        <>
                          <details className="admin-record-document">
                            <summary>View document</summary>
                            <PolicyDocument policy={row} />
                          </details>
                          {!row.platform && (
                            <Button
                              type="button"
                              variant="outline"
                              color="red"
                              size="1"
                              disabled={disabled || !policyDeleteAllowed}
                              onClick={(event) =>
                                onConfirm({ id: row.id, name }, event.currentTarget)
                              }
                            >
                              Delete
                            </Button>
                          )}
                          {!row.platform && !policyDeleteAllowed && (
                            <Text as="p" size="1" color="gray">
                              Connect to this workspace before deleting its policies.
                            </Text>
                          )}
                        </>
                      )}
                      {panel === 'groups' && groupLinkWorkspace && (
                        <Button asChild size="1" variant="outline">
                          <Link
                            to={`/checks?${new URLSearchParams({ resource_group_id: row.id, workspace: groupLinkWorkspace })}`}
                          >
                            Open Checks
                          </Link>
                        </Button>
                      )}
                      <RecordIdentity id={row.id} />
                    </div>
                  </Table.Cell>
                </Table.Row>
              );
            })
          ) : (
            <Table.Row>
              <Table.Cell colSpan={3} className="admin-table-empty">
                <div>
                  <strong>
                    {workspaceSearch.trim() ? (
                      'No matching workspaces'
                    ) : (
                      <>
                        No{' '}
                        {panel === 'keys'
                          ? 'API keys'
                          : panel === 'policies'
                            ? 'policies'
                            : panel === 'groups'
                              ? 'resource groups'
                              : 'workspaces'}{' '}
                        yet
                      </>
                    )}
                  </strong>
                  {!!workspaceSearch.trim() && (
                    <Text as="p" size="2" color="gray">
                      Try another name or slug.
                    </Text>
                  )}
                </div>
              </Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
    </div>
  );
}
export function AdministrationDialogs({
  panel,
  tenant,
  confirm,
  rename,
  pending,
  unknown,
  onConfirmClose,
  onRenameChange,
  onCloseAutoFocus,
  act,
  client,
  error,
}: {
  panel: Panel;
  tenant: string;
  confirm?: ConfirmationTarget;
  rename?: Key;
  pending: boolean;
  unknown: boolean;
  onConfirmClose(removed?: boolean): void;
  onRenameChange(value?: Key): void;
  onCloseAutoFocus(event: Event): void;
  act(operation: () => Promise<void>): Promise<void>;
  client: AdministrationClient;
  error?: Error;
}) {
  const [renameDraft, setRenameDraft] = useState<{ id: string; name: string }>();
  const name = renameDraft?.id === rename?.id ? (renameDraft?.name ?? '') : (rename?.name ?? '');
  const policyInUse = panel === 'policies' && error instanceof APIError && error.status === 409;
  function closeRename() {
    setRenameDraft(undefined);
    onRenameChange();
  }
  return (
    <>
      <Dialog.Root
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !pending) onConfirmClose();
        }}
      >
        <Dialog.Content
          className="console-dialog"
          maxWidth="480px"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <Dialog.Title>{panel === 'keys' ? 'Revoke API key' : 'Delete policy'}</Dialog.Title>
          <Dialog.Description>
            {panel === 'keys'
              ? 'Revocation stops authentication and cannot be undone.'
              : 'A workspace policy can be deleted after every member and API key reference has been removed.'}{' '}
            {panel === 'keys' ? 'Revoke' : 'Delete'} <strong>{confirm?.name}</strong>
            {confirm?.keyPrefix && (
              <>
                {' '}
                (<code>{confirm.keyPrefix}</code>)
              </>
            )}
            ?
          </Dialog.Description>
          {policyInUse ? (
            <Callout.Root color="amber" role="alert" mt="3">
              <Callout.Text>
                <strong>Policy still in use</strong>
                <br />
                {error.message}
              </Callout.Text>
            </Callout.Root>
          ) : (
            error && <ErrorState error={error} />
          )}
          <Flex mt="4" gap="3" justify="end" wrap="wrap">
            <Button variant="outline" disabled={pending} onClick={() => onConfirmClose()}>
              Cancel
            </Button>
            <Button
              color="red"
              disabled={pending || unknown}
              onClick={() => {
                const target = confirm?.id;
                if (target)
                  void act(async () => {
                    if (panel === 'keys') await client.adminRevokeKey(target, tenant);
                    else await client.adminDeletePolicy(target);
                    onConfirmClose(true);
                  });
              }}
            >
              Confirm {panel === 'keys' ? 'revoke' : 'delete'}
            </Button>
          </Flex>
        </Dialog.Content>
      </Dialog.Root>
      <Dialog.Root
        open={!!rename}
        onOpenChange={(open) => {
          if (!open && !pending) closeRename();
        }}
      >
        <Dialog.Content
          className="console-dialog"
          maxWidth="440px"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <Dialog.Title>Rename API key</Dialog.Title>
          <Dialog.Description>
            Use a recognizable person or service name. The secret and permissions stay the same.
          </Dialog.Description>
          {error && <ErrorState error={error} />}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const target = rename;
              if (target)
                void act(async () => {
                  await client.adminRenameKey(target.id, name.trim(), tenant);
                  closeRename();
                });
            }}
          >
            <label>
              Key name
              <TextField.Root
                aria-label="New key name"
                required
                maxLength={128}
                pattern=".*\S.*"
                value={name}
                onChange={(event) => {
                  if (rename) setRenameDraft({ id: rename.id, name: event.target.value });
                }}
              />
            </label>
            <Flex gap="2" mt="4" justify="end" wrap="wrap">
              <Button type="button" variant="outline" disabled={pending} onClick={closeRename}>
                Cancel
              </Button>
              <Button type="submit" disabled={pending || unknown}>
                Save name
              </Button>
            </Flex>
          </form>
        </Dialog.Content>
      </Dialog.Root>
    </>
  );
}
