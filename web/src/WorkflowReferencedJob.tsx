import { Button, Flex, Text } from '@radix-ui/themes';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { useAdministrationAuthenticationError } from './administration-state';
import { ErrorState } from './components';
import { withCredential } from './credential-requests';
import { forwardState } from './monitoring-state';
import { useSession } from './session';
import { workloadOrigin } from './workload-origin';
import { workspaceID } from './workspace';

export function WorkflowReferencedJob({
  name,
  namespace,
  task,
}: {
  name: string;
  namespace: string;
  task: string;
}) {
  const location = useLocation();
  const { client, generation, identity, targetTenant, account } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const scope = workspaceID(identity, targetTenant);
  const accountWorkspace = account?.workspaces.find((workspace) => workspace.id === scope);
  const lookup = useQuery({
    queryKey: ['workflow-referenced-job', generation, scope, namespace, name],
    enabled: false,
    retry: false,
    queryFn: () =>
      withCredential(client!, async () => {
        const live = await client!.definition('jobs', namespace, name);
        if (live.kind !== 'jobs' || live.namespace !== namespace || live.name !== name || !live.uid)
          throw new Error('The Job definition response does not match this task reference.');
        const rows = await client!.jobs(0, undefined, {
          namespace,
          source_uid: live.uid,
          limit: 2,
        });
        const matches = rows.filter(
          (job) =>
            job.source_uid === live.uid &&
            job.namespace === namespace &&
            job.name === name &&
            (!scope || job.tenant_id === scope) &&
            workloadOrigin(job).actionable,
        );
        if (matches.length > 1) throw new Error('More than one active revision matches this Job.');
        const match = matches[0];
        return match && String(match.generation) === String(live.generation) ? match : null;
      }),
  });
  const returnParams = new URLSearchParams(location.search);
  returnParams.set('task', task);
  const jobParams = new URLSearchParams({ tab: 'definition' });
  if (accountWorkspace) {
    returnParams.set('workspace', accountWorkspace.id);
    jobParams.set('workspace', accountWorkspace.id);
  }
  const error = rejected ?? lookup.error;
  return (
    <Flex direction="column" align="start" gap="2">
      <code>{name || 'Not configured'}</code>
      {name &&
        namespace &&
        (lookup.isFetching ? (
          <Text size="1" role="status">
            Checking the current Job…
          </Text>
        ) : error ? (
          <ErrorState
            error={error}
            retry={rejected ? undefined : () => void lookup.refetch()}
            forbiddenHelp="This lookup requires access to the Job definition and active Jobs list."
          />
        ) : lookup.data ? (
          <Link
            className="record-link"
            to={{ pathname: `/jobs/${lookup.data.id}`, search: jobParams.toString() }}
            state={forwardState({ ...location, search: `?${returnParams}` })}
          >
            Open current Job definition
          </Link>
        ) : (
          <>
            {lookup.data === null && (
              <Text size="1">
                A matching active Job revision is unavailable for the current definition.
              </Text>
            )}
            <Button size="1" variant="outline" onClick={() => void lookup.refetch()}>
              Find current Job definition
            </Button>
          </>
        ))}
    </Flex>
  );
}
