import { Button, Checkbox, Flex, Heading, Table, Text, TextField } from '@radix-ui/themes';

export const jobResourceHelp =
  'Job requests and limits accept only CPU, memory and temporary storage in the form and in YAML. ' +
  'The cluster check validates resource settings and policy. Kubernetes evaluates available node capacity during scheduling.';

export type ExecutionResources = {
  requests?: Record<string, string>;
  limits?: Record<string, string>;
};
type Settings = { version: number; retrySafe: boolean; resources?: ExecutionResources };

const dimensions = [
  ['cpu', 'CPU'],
  ['memory', 'Memory'],
  ['ephemeral-storage', 'Temporary storage'],
] as const;

export function ExecutionResourcesSummary({ resources }: { resources?: ExecutionResources }) {
  const rows = dimensions.filter(
    ([name]) => resources?.requests?.[name] || resources?.limits?.[name],
  );
  if (!rows.length)
    return (
      <Text size="1" color="gray">
        No saved requests or limits available.
      </Text>
    );
  return (
    <Table.Root size="1">
      <caption className="sr-only">Saved resource requests and limits</caption>
      <Table.Header>
        <Table.Row>
          <Table.ColumnHeaderCell>Resource</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell>Request</Table.ColumnHeaderCell>
          <Table.ColumnHeaderCell>Limit</Table.ColumnHeaderCell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {rows.map(([name, label]) => (
          <Table.Row key={name}>
            <Table.RowHeaderCell>{label}</Table.RowHeaderCell>
            <Table.Cell>{resources?.requests?.[name] ?? 'Not set'}</Table.Cell>
            <Table.Cell>{resources?.limits?.[name] ?? 'Not set'}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}

export function ExecutionResourcesFields({
  version,
  retrySafe,
  resources,
  disabled = false,
  change,
}: Settings & { disabled?: boolean; change: (settings: Settings) => void }) {
  function edit(group: 'requests' | 'limits', name: string, value: string) {
    const values = { ...resources?.[group] };
    if (value.trim()) values[name] = value;
    else delete values[name];
    change({ version, retrySafe, resources: { ...resources, [group]: values } });
  }
  return (
    <section className="authoring-settings-group">
      <Heading as="h2" size="3" weight="medium">
        Resources
      </Heading>
      <div>
        {version === 0 && (
          <Button
            size="1"
            variant="outline"
            disabled={disabled}
            onClick={() => change({ version: 1, retrySafe: false, resources })}
          >
            Set resource limits
          </Button>
        )}
        {version === 1 && (
          <>
            <div className="manifest-fields">
              {dimensions.flatMap(([name, label]) =>
                (['requests', 'limits'] as const).map((group) => (
                  <label className="form-field" key={`${group}-${name}`}>
                    {label} {group === 'requests' ? 'request' : 'limit'}
                    <TextField.Root
                      aria-label={`${label} ${group === 'requests' ? 'request' : 'limit'}`}
                      disabled={disabled}
                      value={resources?.[group]?.[name] ?? ''}
                      placeholder="Use default"
                      onChange={(event) => edit(group, name, event.target.value)}
                    />
                  </label>
                )),
              )}
            </div>
            <Flex mt="3" align="center" gap="2" asChild>
              <Text as="label" size="2">
                <Checkbox
                  disabled={disabled}
                  checked={retrySafe}
                  onCheckedChange={(value) =>
                    change({ version, retrySafe: value === true, resources })
                  }
                />{' '}
                This task is safe to repeat
              </Text>
            </Flex>
          </>
        )}
      </div>
    </section>
  );
}
