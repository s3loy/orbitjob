import assert from 'node:assert/strict';
import test from 'node:test';
import { schemaConstraints } from './schema-constraints.mjs';

test('numeric alternatives remain visible in English and Chinese reference tables', () => {
  const schema = { type: 'number', minimum: 0, anyOf: [{ type: 'number', maximum: 0 }, { type: 'number', minimum: 0.1 }] };
  assert.equal(schemaConstraints(schema), 'Minimum `0`. At least one of: (Maximum `0`) or (Minimum `0.1`).');
  assert.equal(schemaConstraints(schema, true), '最小值 `0`。至少满足一项：(最大值 `0`) 或 (最小值 `0.1`)。');
});

test('alternatives with structural constraints retain their full schema', () => {
  const branch = { type: 'object', required: ['url'] };
  assert.equal(schemaConstraints({ anyOf: [branch] }), 'At least one of: `{"type":"object","required":["url"]}`.');
});
