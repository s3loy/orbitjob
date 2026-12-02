import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { parse } from 'yaml';
import { generateAPI } from './api-reference.mjs';
import { generateConfiguration } from './config-reference.mjs';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const frontmatter = text => parse(text.match(/^---\n([\s\S]*?)\n---\n/)[1]);

test('generated references use the selected edit branch and exact CRD revision in both languages', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'orbitjob-source-reference-'));
  try {
    for (const sourceBranch of ['main', 'dev']) {
      const sourceRef = (sourceBranch === 'main' ? '1' : '2').repeat(40);
      const englishOutput = path.join(root, sourceBranch, 'en');
      for (const locale of ['', 'zh-cn']) {
        const output = locale ? path.join(root, sourceBranch, locale) : englishOutput;
        await generateAPI({ spec: { paths: {} }, operations: [], output, base: '/preview', locale, englishOutput, sourceBranch });
        await generateConfiguration({ repo, output, base: '/preview', locale, englishOutput, sourceBranch, sourceRef });
        const api = frontmatter(await readFile(path.join(output, 'reference/http/index.md'), 'utf8'));
        assert.equal(api.editUrl, `https://github.com/s3loy/orbitjob/blob/${sourceBranch}/api/openapi.yaml`);
        if (sourceBranch === 'main') assert.equal(api.banner, undefined);
        else assert.match(api.banner.content, locale ? /dev 开发分支/ : /Development/);
        for (const resource of ['scheduledjobs', 'jobruns', 'workflowjobs', 'workflowruns']) {
          const crd = await readFile(path.join(output, `reference/kubernetes/${resource}.md`), 'utf8');
          assert(crd.includes(`https://github.com/s3loy/orbitjob/blob/${sourceRef}/charts/orbitjob/crds/workloads.orbitjob.io_${resource}.yaml`));
          assert(!crd.includes(`/blob/${sourceBranch}/`));
          const metadata = frontmatter(crd);
          if (sourceBranch === 'main') assert.equal(metadata.banner, undefined);
          else assert.match(metadata.banner.content, locale ? /dev 开发分支/ : /Development/);
        }
      }
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
