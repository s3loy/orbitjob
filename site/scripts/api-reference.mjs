import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { stringify } from 'yaml';
import { chineseReferenceText } from './localize.mjs';
import { schemaConstraints } from './schema-constraints.mjs';
import { alignHeadingIDs } from './translation.mjs';

export const apiSlug = (name) => name.toLowerCase();
const cell = (value = '') => String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
const code = (value) => `\`${cell(value)}\``;
const schemaName = (ref) => ref.slice('#/components/schemas/'.length);
const fence = (value) => `\n\n\`\`\`yaml\n${stringify(value).trim()}\n\`\`\`\n`;

const tagNotes = {
  Jobs: ['Use an active job revision ID to trigger work. Look up the resulting Run under Instances.', '使用作业的生效修订版本 ID 触发执行，再到运行实例中查询结果。'],
  Instances: ['Use a ledger instance ID to inspect Attempts or request cancellation. A trigger receipt can arrive before the instance appears here.', '使用执行台账中的实例 ID 查看执行尝试或请求取消。收到触发回执后，实例记录可能稍后才会出现。'],
  Definitions: ['Create or edit a workload definition here. Use the Jobs or Workflows operations to trigger its executable revision.', '通过定义接口创建或修改工作负载，再通过作业或工作流接口触发可执行的修订版本。'],
  Functions: ['Check the saved version and active revision before invoking a Function. Invocation history uses a separate run ID.', '调用 Function 前先核对已保存的版本和当前生效的修订版本。调用历史使用独立的运行 ID。'],
  Logs: ['Use the parent instance or Function invocation to locate its logs. Reading output requires a separate log grant.', '通过运行实例或 Function 调用记录查找日志。读取输出需要单独的日志权限。'],
  Identity: ['Inspect the current credential or check permission for a particular action and target resource.', '查看当前凭据，或检查它能否对指定资源执行某项操作。'],
  Workspaces: ['List the workspaces visible to the current credential. Check workload permissions separately for the selected workspace.', '列出当前凭据可见的工作区。在所选工作区中另行检查工作负载权限。'],
  SLIs: ['Choose the observation source and criteria that an SLO will measure.', '选择 SLO 要使用的观测来源和计量条件。'],
  'SLO Budgets': ['Read the budget calculated for an SLO after its observations have been evaluated.', '查看 Scheduler 根据观测结果计算出的 SLO 预算。'],
};

// Every page is derived from the same contract; no second hand-authored API.
export async function generateAPI({ spec, operations, output, base, locale = '', englishOutput }) {
  const zh = locale === 'zh-cn';
  const schemaHref = (name) => `${base}/docs/reference/http/schemas/${apiSlug(name)}/`;
  const opHref = (id) => `${base}/docs/reference/http/operations/${apiSlug(id)}/`;
  const pages = [];
  const used = new Set();
  async function write(id, title, text) {
    assert(!used.has(id), `Duplicate API slug: ${id}`);
    used.add(id);
    const file = path.join(output, `${id}.md`);
    await mkdir(path.dirname(file), { recursive: true });
    let fenceOpen = false;
    let body = locale === 'zh-cn' ? chineseReferenceText(text) : text;
    body = body.split('\n').map((line) => {
      if (/^\s*```/.test(line)) { fenceOpen = !fenceOpen; return line; }
      // Literal angle-bracket placeholders are prose, not HTML elements.
      return fenceOpen ? line : line.split(/(`+[^`]*`+)/).map((part, index) => index % 2 ? part : part.replaceAll('<', '&lt;').replaceAll('>', '&gt;')).join('');
    }).join('\n');
    if (locale === 'zh-cn') {
      const english = await readFile(path.join(englishOutput, `${id}.md`), 'utf8');
      body = alignHeadingIDs(english.replace(/^---\n[\s\S]*?\n---\n/, '').trim(), body);
    }
    const banner = zh
      ? '当前开发版本的 API 参考。实际安装开放的接口以该环境的 /openapi.json 为准。'
      : 'Development API reference. Read /openapi.json from your installation for its enabled routes.';
    await writeFile(file, `---\ntitle: ${JSON.stringify(title)}\nslug: ${locale ? `${locale}/` : ''}docs/${id.replace(/\/index$/, '')}\nbanner: ${JSON.stringify({ content: banner })}\neditUrl: https://github.com/s3loy/orbitjob/blob/dev/api/openapi.yaml\n---\n\n${body.trim()}\n`);
    pages.push({ route: `${base}/docs/${id.replace(/\/index$/, '')}/`, title });
  }
  function refs(value) {
    if (!value || typeof value !== 'object') return [];
    const found = Object.values(value).flatMap((item) => refs(item));
    if (typeof value.$ref === 'string' && value.$ref.startsWith('#/components/schemas/')) found.push(schemaName(value.$ref));
    return [...new Set(found)];
  }
  function type(schema = {}) {
    if (schema.$ref) { const name = schemaName(schema.$ref); return `[${name}](${schemaHref(name)})`; }
    if (schema.type === 'array') return `array of ${type(schema.items)}`;
    if (schema.oneOf) return schema.oneOf.map(type).join(locale ? ' 或 ' : ' or ');
    if (schema.anyOf) return schema.anyOf.map(type).join(locale ? ' 或 ' : ' or ');
    return `${schema.type || 'object'}${schema.format ? ` (${schema.format})` : ''}`;
  }
  function details(schema) {
    const names = refs(schema);
    return (names.length ? `\nSchema reference: ${names.map((name) => `[${name}](${schemaHref(name)})`).join(', ')}.\n` : '') + fence(schema);
  }
  function fieldDescription(schema = {}, description = schema.description) {
    const itemConstraints = schema.items && schemaConstraints(schema.items, zh);
    return [description, schemaConstraints(schema, zh), itemConstraints && `${zh ? '元素约束' : 'Item constraints'} · ${itemConstraints}`].filter(Boolean).join(' ');
  }
  function schemaSummary(schema = {}) {
    const summary = type(schema);
    const hasInlineShape = value => value.properties || value.additionalProperties !== undefined || value.oneOf || value.anyOf || (value.items && hasInlineShape(value.items));
    if (hasInlineShape(schema)) return summary + details(schema);
    const description = fieldDescription(schema);
    return summary + (description ? `. ${description}` : '');
  }
  const headerList = entries => entries.map(([name, header]) =>
    `- ${code(name)} · ${type(header.schema)}. ${fieldDescription(header.schema, header.description)}`.trimEnd()).join('\n');
  const jsonExample = value => '\n\n```json\n' + JSON.stringify(value, null, 2) + '\n```\n';
  const groups = new Map();
  for (const entry of operations) {
    const op = spec.paths[entry.path][entry.method];
    const parameters = [...(spec.paths[entry.path].parameters || []), ...(op.parameters || [])];
    entry.href = opHref(entry.id);
    entry.summary = op.summary || '';
    entry.permission = op['x-orbitjob-permission'] || null;
    entry.authenticated = (op.security ?? spec.security ?? []).length > 0;
    entry.tagLabel = spec.tags?.find((tag) => tag.name === entry.tag)?.['x-displayName'] || entry.tag;
    if (!groups.has(entry.tag)) groups.set(entry.tag, []);
    groups.get(entry.tag).push(entry);
    let body = `${code(entry.method.toUpperCase())} ${code(entry.path)}\n\n${op.description || op.summary || ''}\n`;
    body += '\n## Access\n\n';
    if (entry.authenticated) {
      const security = op.security ?? spec.security;
      body += security.map((requirement) => Object.keys(requirement).map((name) => {
        const scheme = spec.components?.securitySchemes?.[name];
        return `${code(name)}: ${scheme?.description || 'Use the authentication scheme declared in the contract.'}`;
      }).join(locale ? ' 且 ' : ' and ')).join('\n\nAlternative: ') + '\n';
    } else body += 'This operation does not require authentication.\n';
    body += entry.permission ? `\nRequired policy action: ${code(entry.permission)}. Resource scope and policy boundaries are enforced by the service.\n` : (entry.authenticated ? '\nRead the operation description for its authorization requirements.\n' : '');
    body += `\n[Authentication and calling conventions](${base}/docs/tasks/call-api/).\n`;
    body += '\n## Request\n\n';
    if (parameters.length) {
      body += '| Name | Location | Required | Type | Description |\n| --- | --- | --- | --- | --- |\n';
      for (const param of parameters) body += `| ${code(param.name)} | ${param.in} | ${param.required ? 'Yes' : 'No'} | ${type(param.schema)} | ${cell(fieldDescription(param.schema, param.description))} |\n`;
    } else body += 'No path, query or header parameters are declared.\n';
    const request = op.requestBody;
    if (request) {
      body += `\n### Request body\n\n${request.required ? 'Required' : 'Optional'}. ${request.description || ''}\n`;
      for (const [media, content] of Object.entries(request.content || {})) {
        body += `\n#### ${media}\n\n${schemaSummary(content.schema)}\n`;
        if (content.example !== undefined) body += '\nExample body (replace sample resource IDs with your own):' + jsonExample(content.example);
        if (content.examples) body += '\nExamples:\n' + fence(content.examples);
      }
    } else body += '\nThis operation has no request body.\n';
    const accountEndpoint = entry.path.startsWith('/api/v1/auth/');
    const triggerJob = entry.id === 'triggerJob';
    const startsExecution = ['triggerJob', 'triggerWorkflow', 'invokeFunction'].includes(entry.id);
    const correlatedList = entry.id === 'listInstances';
    const runSequence = triggerJob || correlatedList || entry.id === 'getInstance';
    const endpoint = entry.path.replace(/\{([^}]+)\}/g, (_, name) => `$${name.toUpperCase()}`);
    const query = parameters.filter((p) => p.in === 'query' && p.required).map((p) => `${p.name}=$${p.name.toUpperCase()}`);
    if (runSequence) query.push('tenant_id=$ORBITJOB_TENANT_ID');
    if (correlatedList) query.push('source_uid=$SOURCE_UID', 'occurrence_key=$OCCURRENCE_KEY');
    const lines = [`curl --request ${entry.method.toUpperCase()}`, `  --url "$ORBITJOB_API_URL${endpoint}"`];
    if (runSequence) lines.push('  --fail-with-body');
    if (accountEndpoint) {
      lines.push('  --header "Origin: $ORBITJOB_ORIGIN"');
      if (entry.authenticated || entry.id === 'getConsoleSession') lines.push('  --cookie cookies.txt');
      if (['loginConsole', 'setupConsole', 'acceptConsoleInvitation'].includes(entry.id)) lines.push('  --cookie-jar cookies.txt');
      if (!['get', 'head', 'options'].includes(entry.method) && entry.authenticated) lines.push('  --header "X-CSRF-Token: $ORBITJOB_CSRF_TOKEN"');
    } else if (entry.authenticated) lines.push('  --header "Authorization: Bearer $ORBITJOB_API_KEY"');
    if (startsExecution) lines.push('  --header "X-OrbitJob-Idempotency-Key: ${REQUEST_KEY:?}"');
    for (const param of parameters.filter((p) => p.in === 'header' && p.required && !(startsExecution && p.name === 'X-OrbitJob-Idempotency-Key'))) lines.push(`  --header "${param.name}: $${param.name.toUpperCase().replaceAll('-', '_')}"`);
    for (const value of query) lines.push(`  --url-query "${value}"`);
    if (request?.required) {
      const media = Object.keys(request.content || {})[0] || 'application/json';
      lines.push(`  --header 'Content-Type: ${media}'`, '  --data-binary @request.json');
    }
    body += '\n### cURL template\n\nSet `ORBITJOB_API_URL` to your installation origin.';
    if (endpoint !== entry.path) body += ' Set path variables to the actual resource IDs.';
    if (request?.required) body += ' Create `request.json` using the required body schema.';
    if (runSequence) body += ' Use curl 7.87.0 or later for `--url-query` and `--fail-with-body`.';
    else if (query.length) body += ' Use curl 7.87.0 or later for `--url-query`.';
    if (startsExecution) body += ' In Bash or Zsh, set `REQUEST_KEY` once per intended execution and keep it for retries.';
    body += '\n\n';
    if (accountEndpoint) body += 'Account endpoints use account sessions or the setup, invitation and reset tokens described by each operation. Set `ORBITJOB_ORIGIN` to the exact configured Console origin. For an operation that requires a session, sign in and save its cookies to a private `cookies.txt` file. Before authenticated writes, read the CSRF token from `GET /api/v1/auth/session` using that cookie file and set `ORBITJOB_CSRF_TOKEN`. See the [account guide](' + base + '/docs/operations/accounts/) for token delivery and account setup.\n\n';
    else if (entry.authenticated) body += 'Obtain a dedicated API key with the grants listed above from an administrator authorized to issue it. Set `ORBITJOB_API_KEY` to that key in your private terminal. Open **Administration → API keys → API connection details** for the API origin and selected workspace ID.\n\n';
    if (!accountEndpoint && runSequence) {
      body += 'Use `ORBITJOB_TENANT_ID` for your tenant key\'s tenant or the authorized target of a platform key.';
      if (correlatedList) body += ' Set `SOURCE_UID` from the selected job and `OCCURRENCE_KEY` from its trigger receipt.';
      body += ' Follow [Call the Admin API](' + base + '/docs/tasks/call-api/) for the complete trigger and observation sequence.\n\n';
    } else if (!accountEndpoint && entry.authenticated && parameters.some((p) => p.in === 'query' && p.name === 'tenant_id')) {
      body += 'For a platform key on a tenant-scoped operation, pass the authorized target as `tenant_id`.\n\n';
    }
    body += `\`\`\`bash\n${lines.join(' \\\n')}\n\`\`\`\n`;
    if (entry.id === 'acceptConsoleInvitation') {
      body += '\n### Accept as an existing account\n\nThe preceding template is the anonymous new-account flow. To accept with an existing account, first sign in and keep its private cookie jar. Read its current CSRF token, then submit `request.json` containing the invitation `token`; an optional `username` must match the signed-in account. Do not submit another account\'s password to claim its membership.\n\n```bash\ncurl --request POST \\\n  --url "$ORBITJOB_API_URL/api/v1/auth/invitations/accept" \\\n  --header "Origin: $ORBITJOB_ORIGIN" \\\n  --header "X-CSRF-Token: $ORBITJOB_CSRF_TOKEN" \\\n  --header \'Content-Type: application/json\' \\\n  --cookie cookies.txt \\\n  --cookie-jar cookies.txt \\\n  --data-binary @request.json\n```\n';
    }
    body += '\n## Responses\n';
    const responses = Object.entries(op.responses || {});
    const commonHeaders = Object.entries(responses[0]?.[1].headers || {}).filter(([name, header]) =>
      responses.length > 1 && responses.every(([, response]) => isDeepStrictEqual(response.headers?.[name], header)));
    const commonNames = new Set(commonHeaders.map(([name]) => name));
    if (commonHeaders.length) body += '\nHeaders on all documented responses\n\n' + headerList(commonHeaders) + '\n';
    for (const [status, response] of responses) {
      body += `\n### ${status}: ${response.description || 'Response'}\n`;
      if (!response.content) body += '\nNo response body is declared.\n';
      for (const [media, content] of Object.entries(response.content || {})) {
        body += `\n${code(media)} · ${schemaSummary(content.schema)}\n`;
        if (content.example !== undefined) body += '\nExample response' + jsonExample(content.example);
        if (content.examples) body += '\nExamples:\n' + fence(content.examples);
      }
      const headers = Object.entries(response.headers || {}).filter(([name]) => !commonNames.has(name));
      if (headers.length) body += '\nResponse headers\n\n' + headerList(headers) + '\n';
    }
    const contractBase = zh ? base.replace(/\/zh-cn$/, '') : base;
    const tagSlug = entry.tag.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    body += `\n[Open this operation in the API explorer](${base}/api/#tag/${tagSlug}/${entry.id}) · [Download OpenAPI](${contractBase}/openapi.json)\n`;
    await write(`reference/http/operations/${apiSlug(entry.id)}`, op.summary || entry.id, body);
  }
  for (const [name, schema] of Object.entries(spec.components?.schemas || {})) {
    let body = `${schema.description || 'This schema describes request or response data.'}\n`;
    if (schema.properties) {
      body += '\n## Fields\n\nRequired fields must be present in the containing object. An optional object can contain required fields that apply only when that object is supplied.\n\n| Field | Required | Type | Description |\n| --- | --- | --- | --- |\n';
      for (const [key, property] of Object.entries(schema.properties)) body += `| ${code(key)} | ${schema.required?.includes(key) ? 'Yes' : 'No'} | ${type(property)} | ${cell(fieldDescription(property))} |\n`;
    }
    body += '\n## Complete schema\n' + details(schema);
    const consumers = operations.filter((entry) => refs(spec.paths[entry.path][entry.method]).includes(name));
    if (consumers.length) body += '\n## Used by\n\n' + consumers.map((entry) => `- [${entry.method.toUpperCase()} ${entry.path}](${entry.href})`).join('\n') + '\n';
    await write(`reference/http/schemas/${apiSlug(name)}`, name, body);
  }
  const contractBase = locale === 'zh-cn' ? base.replace(/\/zh-cn$/, '') : base;
  let index = `[Calling the API](${base}/docs/tasks/call-api/) · [API explorer](${base}/api/) · [Download OpenAPI](${contractBase}/openapi.json)\n`;
  index += zh
    ? '\n打开下方任一接口，查看所需权限、参数、请求体和响应。要确认实际安装开放了哪些接口，从该环境的 Admin API 读取 `/openapi.json`。\n'
    : '\nChoose an operation below for its permissions, parameters, request body and responses. For the routes enabled on a particular installation, fetch `/openapi.json` from its Admin API.\n';
  for (const [tag, entries] of groups) {
    const note = tagNotes[tag]?.[zh ? 1 : 0];
    index += `\n## ${entries[0].tagLabel || tag}\n\n${note ? note + '\n\n' : ''}| Operation | Purpose |\n| --- | --- |\n`;
    for (const entry of entries) index += `| [${entry.method.toUpperCase()} ${entry.path}](${entry.href}) | ${cell(entry.summary)} |\n`;
  }
  await write('reference/http/index', locale === 'zh-cn' ? 'API 参考' : 'API reference', index);
  return pages;
}
