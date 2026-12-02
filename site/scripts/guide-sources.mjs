import assert from 'node:assert/strict';
import path from 'node:path';
import { documentationSourceRef } from './site-config.mjs';

export const groups = [
  ['getting-started', 'Getting started', 'Install OrbitJob locally and run your first container job.'],
  ['setup', 'Installation', 'Check prerequisites and install OrbitJob on Kubernetes.'],
  ['concepts', 'Concepts', 'How OrbitJob runs work, records outcomes and grants access.'],
  ['tasks', 'Tasks', 'Create jobs, follow runs, read output and manage access.'],
  ['tutorials', 'Tutorials', 'Run a job in the Console and inspect its result.'],
  ['reference', 'Reference', 'Look up API operations, fields, commands and defaults.'],
  ['operations', 'Operations', 'Monitor, troubleshoot, back up and upgrade an installation.'],
  ['contribute', 'Contributing', 'Build locally, run checks and contribute changes.'],
].map(([id, title, description]) => ({ id, title, description }));

export const chineseGroups = {
  'getting-started': ['开始使用', '在本地安装 OrbitJob，并运行第一个容器作业。'],
  concepts: ['概念', '了解 OrbitJob 如何执行工作负载、记录结果和授予访问权限。'],
  tasks: ['任务', '创建作业、跟踪执行、读取日志和管理权限。'],
  tutorials: ['教程', '在 Console 中运行作业并查看结果。'],
  reference: ['参考', '查阅接口、字段、命令和默认值。'],
  setup: ['安装', '核对集群前提，在 Kubernetes 上安装 OrbitJob。'],
  operations: ['运维', '监控、排查、备份和升级安装环境。'],
  contribute: ['参与贡献', '在本地构建和测试，为项目提交变更。'],
};

// Topic identities remain independent of source filenames and headings.
export const guides = [
  ['docs/getting-started.md', 'getting-started'],
  ['docs/architecture.md', 'concepts/architecture'],
  ['docs/concepts/execution-model.md', 'concepts/execution-model'],
  ['SECURITY.md', 'concepts/security'],
  ...['manage-jobs', 'trigger-and-observe', 'cancel-a-run', 'read-logs', 'manage-access', 'call-api', 'checks-and-slos', 'functions-and-workflows'].map(id => [`docs/tasks/${id}.md`, `tasks/${id}`]),
  ['docs/tutorials/first-job.md', 'tutorials/first-job'],
  ['docs/cli.md', 'reference/cli'],
  ['docs/database-setup.md', 'reference/database'],
  ['docs/execution-logs.md', 'reference/execution-logs'],
  ['docs/reference/configuration.md', 'reference/configuration'],
  ['docs/reference/http-conventions.md', 'reference/http-conventions'],
  ['docs/reference/access-policies.md', 'reference/access-policies'],
  ['docs/reference/workload-resources.md', 'reference/workload-resources'],
  ['docs/setup/prerequisites.md', 'setup/prerequisites'],
  ['docs/setup/installation.md', 'setup/installation'],
  ['docs/accounts.md', 'operations/accounts'],
  ...['upgrading', 'backup-and-recovery', 'monitoring', 'troubleshooting', 'registry-mirrors'].map(id => [`docs/operations/${id}.md`, `operations/${id}`]),
  ['docs/known-issues.md', 'operations/limitations'],
  ['docs/local-maintenance.md', 'operations/maintenance'],
  ['CONTRIBUTING.md', 'contribute/overview'],
  ['docs/local-deployment.md', 'contribute/local-development'],
  ['docs/loadtest-guide.md', 'contribute/load-testing'],
  ['docs/ci.md', 'contribute/ci'],
  ['docs/project-site.md', 'contribute/documentation'],
].map(([source, id]) => ({ source, id, group: id.split('/')[0] }));

export function validateGuides(entries = guides) {
  const ids = new Set();
  const sources = new Set();
  for (const { source, id, group } of entries) {
    assert(/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(id), `Invalid topic identity: ${id}`);
    assert(!ids.has(id), `Duplicate topic identity: ${id}`);
    assert(!sources.has(source), `Duplicate content source: ${source}`);
    assert(groups.some(({ id }) => id === group), `Unknown documentation group: ${group}`);
    assert(!source.startsWith('/') && !source.split('/').includes('..'), `Unsafe content source: ${source}`);
    ids.add(id); sources.add(source);
  }
}

export function rewriteLinks(text, source, routes, base, sourceRef = documentationSourceRef()) {
  let fence;
  const output = [], prose = [];
  const flush = () => {
    if (!prose.length) return;
    output.push(prose.join('\n').replace(/(`+)[^`]*?\1|(!?\[[^\]]+\])\(([^\s)]+)\)/g, (match, code, label, target) => {
      if (code || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(target)) return match;
      const position = target.search(/[?#]/);
      const file = position < 0 ? target : target.slice(0, position);
      const suffix = position < 0 ? '' : target.slice(position);
      if (file.startsWith('/')) return match;
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(source), file));
      if (routes.has(resolved)) return `${label}(${routes.get(resolved)}${suffix})`;
      if (resolved === 'api/openapi.yaml') return `${label}(${base}/openapi.json)`;
      const kind = file.endsWith('/') ? 'tree' : 'blob';
      return `${label}(https://github.com/s3loy/orbitjob/${kind}/${sourceRef}/${resolved}${suffix})`;
    }));
    prose.length = 0;
  };
  for (const line of text.split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (marker) {
      flush();
      if (!fence) fence = { marker: marker[1][0], length: marker[1].length };
      else if (marker[1][0] === fence.marker && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
      output.push(line);
    } else if (fence || !line.trim()) {
      flush();
      output.push(line);
    } else {
      prose.push(line);
    }
  }
  flush();
  return output.join('\n');
}
