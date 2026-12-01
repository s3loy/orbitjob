import { useQuery } from '@tanstack/react-query';
import { useAdministrationAuthenticationError } from './administration-state';
import { withCredential } from './credential-requests';
import { useSession } from './session';
import { workspaceID } from './workspace';

export function useCollectionCreateAccess(resource: 'check' | 'function' | 'slo', enabled = true) {
  const { client, generation, identity, mode, targetTenant } = useSession();
  const rejected = useAdministrationAuthenticationError(client);
  const tenant = workspaceID(identity, targetTenant);
  const group = identity?.group_id || '*';
  const target = {
    action: `${resource}:Create`,
    resource: `orbitjob:${tenant}:${group}:${resource}/*`,
  };
  const access = useQuery({
    queryKey: ['collection-create-access', generation, tenant, group, resource],
    enabled: enabled && mode === 'live' && Boolean(client && tenant) && !rejected,
    retry: false,
    queryFn: () => withCredential(client!, () => client!.identity([target], tenant)),
  });
  const allowed = access.data?.capabilities.find(
    (item) => item.action === target.action && item.resource === target.resource,
  )?.allowed;
  return { allowed, checking: access.isLoading };
}
