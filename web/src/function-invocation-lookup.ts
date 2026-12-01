import type { M4Client } from './api/m4';

export async function findFunctionInvocation(
  client: Pick<M4Client, 'functionRuns'>,
  functionID: string,
  occurrence: string,
  exactFilter: boolean,
) {
  const pageSize = 20;
  for (let offset = 0; offset < 1_000; offset += pageSize) {
    const rows = await client.functionRuns(
      functionID,
      exactFilter ? { occurrence_key: occurrence, limit: 2 } : { offset, limit: pageSize },
    );
    const matches = rows.filter(
      (row) => row.occurrence_key === occurrence && String(row.function_id) === functionID,
    );
    if (matches.length > 1)
      throw new Error('Multiple records match this request. Automatic linking is unavailable.');
    if (matches[0]) return matches[0];
    if (exactFilter || rows.length < pageSize) return null;
  }
  throw new Error(
    'This request is outside the first 1,000 history records. Open history to continue.',
  );
}
