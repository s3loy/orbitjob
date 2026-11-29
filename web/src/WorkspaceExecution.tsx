import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Flex, Heading, Text } from '@radix-ui/themes';
import { copyText } from './clipboard';
import { ErrorState } from './components';
import { useSession } from './session';
import { namespaceCatalogKnown } from './workspace';

export function WorkspaceExecution({ tenant, name }: { tenant: string; name: string }) {
  const session = useSession();
  const [copyStatus, setCopyStatus] = useState('');
  const mapping = useQuery({
    queryKey: ['workspace-execution', session.generation, tenant],
    queryFn: () => session.client!.identity([], tenant),
    initialData: session.targetTenant === tenant ? session.identity : undefined,
  });
  const known = !mapping.error && namespaceCatalogKnown(mapping.data);
  const namespaces = known ? (mapping.data?.workload_namespaces ?? []) : [];

  return (
    <section
      id="workspace-execution-setup"
      className="workspace-execution"
      aria-label="Workspace execution setup"
      tabIndex={-1}
    >
      <Flex justify="between" align="start" gap="3" wrap="wrap">
        <div>
          <Heading as="h2" size="3">
            Execution setup for {name}
          </Heading>
          {mapping.isPending ? (
            <Text as="p" size="2" role="status" mt="2">
              Checking execution configuration…
            </Text>
          ) : mapping.error ? (
            <ErrorState error={mapping.error} />
          ) : !known ? (
            <Text as="p" size="2" color="gray" mt="2">
              This installation did not report its namespace mapping.
            </Text>
          ) : namespaces.length ? (
            <Text as="p" size="2" mt="2">
              Configured execution namespaces <code>{namespaces.join(', ')}</code>
            </Text>
          ) : (
            <Text as="p" size="2" mt="2">
              No execution namespace assigned. Assign one before creating or running workloads.
            </Text>
          )}
        </div>
        <Button
          type="button"
          size="1"
          variant="outline"
          disabled={mapping.isFetching}
          onClick={() => void mapping.refetch()}
        >
          Recheck execution setup
        </Button>
      </Flex>
      {known && !namespaces.length && (
        <>
          <Text as="p" size="2" color="gray" mt="2">
            In the installation’s Helm values, add a mapping from the execution namespace to this
            workspace in <code>operator.namespaceTenants</code>. Keep existing mappings when
            applying the upgrade so the chart preserves their Kubernetes permissions.
          </Text>
          <Flex align="center" gap="3" wrap="wrap" mt="3">
            <code>{tenant}</code>
            <Button
              type="button"
              size="1"
              variant="outline"
              onClick={async () => {
                setCopyStatus(
                  (await copyText(tenant))
                    ? 'Workspace ID copied.'
                    : 'Select the workspace ID to copy.',
                );
              }}
            >
              Copy workspace ID
            </Button>
            {copyStatus && (
              <Text as="span" size="1" role="status">
                {copyStatus}
              </Text>
            )}
          </Flex>
        </>
      )}
    </section>
  );
}
