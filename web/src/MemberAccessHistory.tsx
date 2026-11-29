import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Dialog, Flex, Table, Text } from '@radix-ui/themes';
import { type AccountUser, type MemberAccessEvent } from './api/accounts';
import { ErrorState, Loading } from './components';
import { copyText } from './clipboard';
import { useSession } from './session';

const timestamp = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'long' });
type Workspace = { id: string; name: string };

export function MemberAccessHistoryButton({
  workspace,
  member,
  disabled,
}: {
  workspace: Workspace;
  member: AccountUser;
  disabled: boolean;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger>
        <Button
          size="1"
          variant="outline"
          aria-label={`Access history for ${member.username}`}
          disabled={disabled}
        >
          Access history
        </Button>
      </Dialog.Trigger>
      <Dialog.Content maxWidth="760px">
        <Dialog.Title>Access history for {member.username}</Dialog.Title>
        <Dialog.Description size="2" mb="3">
          Up to 20 saved access and status updates in {workspace.name}, newest first. Initial
          membership and other workspace activity are outside this history.
        </Dialog.Description>
        <MemberAccessHistory workspace={workspace} member={member} />
        <Flex justify="end" mt="4">
          <Dialog.Close>
            <Button variant="outline">Close</Button>
          </Dialog.Close>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}

function MemberAccessHistory({ workspace, member }: { workspace: Workspace; member: AccountUser }) {
  const session = useSession();
  const [copyStatus, setCopyStatus] = useState('');
  const history = useQuery({
    queryKey: [
      'account-directory',
      session.generation,
      'member-access-history',
      workspace.id,
      member.id,
      session.account?.recent_auth_until,
    ],
    queryFn: () => session.accounts!.memberAccessHistory(workspace.id, member.id),
    enabled: !!session.accounts,
    gcTime: 0,
    retry: false,
  });
  if (history.isPending || history.isFetching) return <Loading />;
  if (history.error)
    return <ErrorState error={history.error} retry={() => void history.refetch()} />;
  if (!history.data.items.length)
    return <Text as="p">No saved access updates for this member.</Text>;
  async function copy(event: MemberAccessEvent, action: string, button: HTMLButtonElement) {
    const record = [
      `OrbitJob member access record #${event.id}`,
      `Workspace: ${workspace.name} (${workspace.id})`,
      `Member: ${member.username}`,
      `Actor: ${event.actor_username ?? 'Unavailable'}`,
      `Recorded at: ${event.created_at}`,
      `Update: ${action}`,
      ...(event.role ? [`Role in update: ${event.role}`] : []),
    ].join('\n');
    setCopyStatus(
      (await copyText(record, button.closest<HTMLElement>('[role="dialog"]') ?? undefined))
        ? `Record #${event.id} copied.`
        : 'Copy unavailable. Select the record details to copy them manually.',
    );
  }
  return (
    <>
      <Table.Root variant="surface" size="2">
        <Table.Header>
          <Table.Row>
            <Table.ColumnHeaderCell>Time</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Actor</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Update</Table.ColumnHeaderCell>
            <Table.ColumnHeaderCell>Record</Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {history.data.items.map((event) => {
            const action =
              [
                event.recorded_access && 'Access settings saved',
                event.status === 'active' && 'Membership set to active',
                event.status === 'disabled' && 'Membership set to disabled',
              ]
                .filter(Boolean)
                .join(' · ') || 'Update details unavailable';
            return (
              <Table.Row key={event.id}>
                <Table.Cell>
                  <time dateTime={event.created_at}>
                    {timestamp.format(new Date(event.created_at))}
                  </time>
                </Table.Cell>
                <Table.Cell>{event.actor_username ?? 'Unavailable'}</Table.Cell>
                <Table.Cell>
                  {action}
                  {event.recorded_access && (
                    <Text as="p" size="1" color="gray">
                      {event.role ? `Role in update: ${event.role}` : 'Role unavailable'}
                    </Text>
                  )}
                </Table.Cell>
                <Table.Cell>
                  <Flex align="center" gap="2">
                    #{event.id}
                    <Button
                      size="1"
                      variant="ghost"
                      aria-label={`Copy record #${event.id}`}
                      onClick={(click) => void copy(event, action, click.currentTarget)}
                    >
                      Copy
                    </Button>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            );
          })}
        </Table.Body>
      </Table.Root>
      {history.data.has_more && (
        <Text as="p" size="2" mt="2">
          Older updates are not shown.
        </Text>
      )}
      {copyStatus && (
        <Text as="p" size="2" role="status" mt="2">
          {copyStatus}
        </Text>
      )}
    </>
  );
}
