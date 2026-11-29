import { useQuery } from '@tanstack/react-query';
import type { FunctionDefinition } from './api/m4';
import { withCredential } from './credential-requests';
import { useSession } from './session';

export function useFunctionUpdateAccess(
  definition: Pick<FunctionDefinition, 'id' | 'tenant_id' | 'resource_group_id'> | undefined,
  enabled: boolean,
) {
  const { client, generation, mode } = useSession();
  const target = definition && {
    action: 'function:Update',
    resource: `orbitjob:${definition.tenant_id}:${definition.resource_group_id || '*'}:function/${definition.id}`,
  };
  const query = useQuery({
    queryKey: ['function-update-access', generation, target?.resource],
    enabled: enabled && mode === 'live' && Boolean(client && target),
    retry: false,
    queryFn: () =>
      withCredential(client!, () => client!.identity([target!], definition!.tenant_id)),
  });
  const decision = query.data?.capabilities.find(
    (probe) => probe.action === target?.action && probe.resource === target?.resource,
  );
  return {
    denied: decision?.allowed === false,
    checking: query.isLoading,
    refresh: query.isEnabled ? query.refetch : undefined,
  };
}
