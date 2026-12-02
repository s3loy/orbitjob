import assert from 'node:assert/strict';
import test from 'node:test';
import { guides, validateGuides, rewriteLinks } from './guide-sources.mjs';
import { documentationSourceBranch, documentationSourceRef } from './site-config.mjs';

test('topics have distinct sources and structured identities', () => {
  validateGuides();
  assert(guides.some(guide => guide.id === 'tasks/read-logs'));
  assert.throws(() => validateGuides([guides[0],guides[0]]), /Duplicate topic/);
  assert.throws(() => validateGuides([{source:'../private.md',id:'tasks/unsafe',group:'tasks'}]), /Unsafe/);
});

test('published source links respect the deployment base and keep fragments', () => {
  const routes = new Map([['docs/accounts.md','/preview/docs/operations/accounts/']]);
  assert.equal(rewriteLinks('[Accounts](../accounts.md#sessions)','docs/tasks/example.md',routes,'/preview'), '[Accounts](/preview/docs/operations/accounts/#sessions)');
  assert.equal(rewriteLinks('[Contract](../../api/openapi.yaml)','docs/tasks/example.md',routes,'/preview'), '[Contract](/preview/openapi.json)');
});

test('published repository source references identify the exact build commit', () => {
  const cloudflare = '1'.repeat(40), actions = '2'.repeat(40);
  assert.equal(documentationSourceRef({}), 'main');
  assert.equal(documentationSourceRef({ CF_PAGES_COMMIT_SHA: cloudflare }), cloudflare);
  assert.equal(documentationSourceRef({ ORBITJOB_DOCS_SOURCE_SHA: actions }), actions);
  assert.equal(documentationSourceRef({ ORBITJOB_DOCS_SOURCE_SHA: actions, CF_PAGES_COMMIT_SHA: cloudflare, CF_PAGES_BRANCH: 'dev' }), actions);
  assert.throws(() => documentationSourceRef({ CF_PAGES_COMMIT_SHA: 'main' }), /full commit SHA/);
  assert.equal(rewriteLinks('[Chart](charts/orbitjob/Chart.yaml)', 'README.md', new Map(), '', actions),
    `[Chart](https://github.com/s3loy/orbitjob/blob/${actions}/charts/orbitjob/Chart.yaml)`);
  assert.equal(rewriteLinks('[Code](internal/core/)', 'CONTRIBUTING.md', new Map(), '', actions),
    `[Code](https://github.com/s3loy/orbitjob/tree/${actions}/internal/core/)`);
});

test('source branches follow main production and dev preview deployments', () => {
  for (const [env, branch] of [
    [{}, 'main'],
    [{ CF_PAGES_BRANCH: 'main' }, 'main'],
    [{ CF_PAGES_BRANCH: 'dev' }, 'dev'],
    [{ GITHUB_REF_NAME: 'dev' }, 'dev'],
    [{ CF_PAGES_BRANCH: 'main', GITHUB_REF_NAME: 'dev' }, 'main'],
    [{ GITHUB_REF_NAME: 'v0.3.0' }, 'main'],
    [{ GITHUB_REF_NAME: '123/merge' }, 'main'],
  ]) {
    assert.equal(documentationSourceBranch(env), branch);
    assert.equal(documentationSourceRef(env), branch);
    const sha = '3'.repeat(40);
    assert.equal(documentationSourceRef({ ...env, CF_PAGES_COMMIT_SHA: sha }), sha);
  }
});

test('link rewriting preserves inline literals and CommonMark fences', () => {
  const routes = new Map([['README.md','/preview/']]);
  const literal = '````md\n```\n[Readme](README.md)\n~~~\n````\n`[Readme](README.md)`\n[Readme](README.md)';
  assert.equal(rewriteLinks(literal,'USAGE.md',routes,'/preview'),literal.replace(/\n\[Readme\]\(README.md\)$/,'\n[Readme](/preview/)'));
});

test('wrapped link labels are rewritten without changing wrapped code spans or fences', () => {
  const routes = new Map([['docs/accounts.md', '/preview/docs/operations/accounts/']]);
  const source = '[Account\nadministration](../accounts.md#sessions)\n\n`[Account\nadministration](../accounts.md#sessions)`\n\n~~~md\n[Account\nadministration](../accounts.md#sessions)\n~~~';
  assert.equal(rewriteLinks(source, 'docs/tasks/example.md', routes, '/preview'),
    source.replace('../accounts.md#sessions', '/preview/docs/operations/accounts/#sessions'));
});
