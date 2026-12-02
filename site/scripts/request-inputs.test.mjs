import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { generateAPI } from './api-reference.mjs';

test('resource-dependent request pages retain schemas and require actual inputs without synthesizing bodies', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'orbitjob-request-inputs-'));
  const cases = [
    ['createCheck', '/checks', 'post', 'check_config.url'],
    ['createSLI', '/slis', 'post', 'source_uid'],
    ['createSLO', '/slos', 'post', 'sli_id'],
    ['applyworkflowDefinition', '/definitions/workflows/{namespace}/{name}', 'put', 'tasks[].jobRef.name'],
    ['updateFunction', '/functions/{id}', 'put', 'expected_version'],
    ['pauseCheck', '/checks/{id}/pause', 'post', 'version'],
  ];
  try {
    const englishOutput = path.join(root, 'en');
    for (const locale of ['', 'zh-cn']) {
      const output = locale ? path.join(root, locale) : englishOutput;
      const spec = { paths: {}, components: { schemas: {} } };
      const operations = cases.map(([id, url, method]) => {
        spec.paths[url] = { [method]: {
          operationId: id,
          summary: locale ? '准备实际请求输入' : 'Prepare actual request inputs',
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' } } } },
          responses: { 200: { description: locale ? '已受理' : 'Accepted' } },
        } };
        return { id, path: url, method, tag: 'Requests' };
      });
      await generateAPI({ spec, operations, output, base: '/docs-test', locale, englishOutput });
      for (const [id, , , requiredInput] of cases) {
        const content = await readFile(path.join(output, 'reference/http/operations', `${id.toLowerCase()}.md`), 'utf8');
        assert(content.includes(requiredInput), `${locale || 'English'} ${id} omits its actual input source`);
        assert(content.includes('application/json'), `${id} lost its request schema`);
        assert(content.includes('--data-binary @request.json'), `${id} lost the caller-supplied request body`);
        assert(!content.includes('```json'), `${id} synthesized an unestablished request body`);
        assert(!/payments|billing-|https:\/\/example\.com/i.test(content));
        assert(locale ? /[\p{Script=Han}]/u.test(content) : /Read|Obtain|Select|List/.test(content));
      }
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('technical example pages state image and write-identity prerequisites before the body', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'orbitjob-technical-inputs-'));
  try {
    const spec = { paths: { '/definitions/jobs/{namespace}/{name}': { put: {
      operationId: 'applyjobDefinition', summary: 'Validate a Job definition',
      requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' }, example: { dry_run: true } } } },
      responses: { 200: { description: 'Checked' } },
    } } }, components: { schemas: {} } };
    const operations = [{ id: 'applyjobDefinition', path: '/definitions/jobs/{namespace}/{name}', method: 'put', tag: 'Definitions' }];
    await generateAPI({ spec, operations, output: root, base: '/docs-test' });
    const content = await readFile(path.join(root, 'reference/http/operations/applyjobdefinition.md'), 'utf8');
    assert(content.includes('UUID generated once for this exact write intent'));
    assert(content.includes('approved image'));
    assert(content.includes('live definition and supply its UID and resourceVersion'));
    assert(content.indexOf('UUID generated once') < content.indexOf('```json'));
    assert(content.includes('Review the input requirements above'));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
