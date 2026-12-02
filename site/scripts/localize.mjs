import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

export async function loadChineseAPI(directory) {
  const dictionary = {};
  for (const file of (await readdir(directory)).filter((name) => name.endsWith('.json')).sort()) {
    const entries = JSON.parse(await readFile(path.join(directory, file), 'utf8'));
    for (const [english, chinese] of Object.entries(entries)) {
      assert(typeof chinese === 'string' && chinese.trim(), `Empty Chinese API translation in ${file}: ${english}`);
      assert(!dictionary[english] || dictionary[english] === chinese, `Conflicting Chinese API translation: ${english}`);
      dictionary[english] = chinese;
    }
  }
  return dictionary;
}

export function translateOpenAPI(source, dictionary) {
  const spec = structuredClone(source);
  const missing = new Set();
  const translate = (value) => {
    if (typeof value !== 'string' || !value.trim()) return value;
    if (!dictionary[value]) { missing.add(value); return value; }
    return dictionary[value];
  };
  function visit(value, key = '') {
    if (!value || typeof value !== 'object') return;
    // Example payloads are executable wire data, not translation material.
    if (['example', 'examples', 'default', 'enum'].includes(key)) return;
    for (const [name, item] of Object.entries(value)) {
      if (['title', 'summary', 'description'].includes(name) && typeof item === 'string') value[name] = translate(item);
      else visit(item, name);
    }
  }
  visit(spec);
  const tagNames = [...new Set(Object.values(spec.paths).flatMap((item) => Object.values(item)
    .flatMap((operation) => operation?.tags || [])))];
  const existing = new Map((spec.tags || []).map((tag) => [tag.name, tag]));
  spec.tags = tagNames.map((name) => ({ ...existing.get(name), name, 'x-displayName': translate(name) }));
  assert.equal(missing.size, 0, `Missing Chinese API text:\n${[...missing].join('\n')}`);
  return spec;
}

const labels = [
  ['## Access', '## 访问权限'], ['## Request', '## 请求'], ['## Responses', '## 响应'],
  ['### Request body', '### 请求体'], ['### cURL template', '### cURL 调用模板'],
  ['## Fields', '## 字段'], ['## Complete schema', '## 完整 Schema'], ['## Used by', '## 使用此 Schema 的接口'],
  ['| Name | Location | Required | Type | Description |', '| 参数名 | 位置 | 必填 | 类型 | 说明 |'],
  ['| Field | Required | Type | Description |', '| 字段 | 必填 | 类型 | 说明 |'],
  ['| Operation | Purpose |', '| 接口 | 用途 |'], ['| Yes |', '| 是 |'], ['| No |', '| 否 |'],
  ['Schema reference: ', '相关 Schema：'], ['Required policy action: ', '所需策略 action：'],
  ['. Resource scope and policy boundaries are enforced by the service.', '。资源范围和策略边界由服务端校验。'],
  ['[Authentication and calling conventions]', '[认证方式与调用约定]'],
  ['This operation does not require authentication.', '此接口无需认证。'],
  ['Read the operation description for its authorization requirements.', '授权要求见本接口说明。'],
  ['No path, query or header parameters are declared.', '此接口没有声明路径、查询或请求头参数。'],
  ['This operation has no request body.', '此接口不接收请求体。'],
  ['No response body is declared.', '此响应没有声明响应体。'], ['Response headers', '响应头'],
  ['Headers on all documented responses', '各响应共有的响应头'], ['Example response', '响应示例'],
  ['Illustrative request body. Review the input requirements above before preparing your request:', '请求体示意。准备实际请求前，请先核对上方的输入要求：'],
  ['Examples:', '示例：'], ['This schema describes request or response data.', '此 Schema 描述请求或响应中的数据。'],
  ['Required fields must be present in the containing object. An optional object can contain required fields that apply only when that object is supplied.', '必填表示该字段在所属对象中必填。可选对象中也可能包含必填字段；只有提供该对象时，才需要包含这些字段。'],
  ['Set `ORBITJOB_API_URL` to your installation origin.', '将 `ORBITJOB_API_URL` 设为安装实例的 API 地址。'],
  [' Set path variables to the actual resource IDs.', ' 路径变量使用实际资源 ID。'],
  [' Create `request.json` using the required body schema.', ' 按请求体 Schema 准备 `request.json`。'],
  [' Use curl 7.87.0 or later for `--url-query`.', ' `--url-query` 需要 curl 7.87.0 或更高版本。'],
  [' Use curl 7.87.0 or later for `--url-query` and `--fail-with-body`.', ' 请使用 curl 7.87.0 或更高版本，以使用 `--url-query` 和 `--fail-with-body`。'],
  ['Use `ORBITJOB_TENANT_ID` for your tenant key\'s tenant or the authorized target of a platform key.', '将 `ORBITJOB_TENANT_ID` 设为租户密钥所属租户或平台密钥已获授权的目标租户。'],
  [' In Bash or Zsh, set `REQUEST_KEY` once per intended execution and keep it for retries.', ' 在 Bash 或 Zsh 中为每次预期执行设置一次 `REQUEST_KEY`，重试时沿用。'],
  [' Set `SOURCE_UID` from the selected job and `OCCURRENCE_KEY` from its trigger receipt.', ' 使用所选作业的源 UID 设置 `SOURCE_UID`，使用其触发回执中的触发标识设置 `OCCURRENCE_KEY`。'],
  [' Follow [Call the Admin API]', ' 参阅[调用 Admin API]'],
  [' for the complete trigger and observation sequence.', '了解完整的触发和观察步骤。'],
  ['For a platform key on a tenant-scoped operation, pass the authorized target as `tenant_id`.', '使用平台密钥调用租户范围内的接口时，通过 `tenant_id` 传入已授权的目标租户。'],
  ['[Open this operation in the API explorer]', '[在 API 浏览器中查看此接口]'],
  ['[Calling the API]', '[API 调用指南]'], ['[API explorer]', '[API 浏览器]'], ['[Download OpenAPI]', '[下载原始 OpenAPI]'],
  ['Account endpoints use account sessions or the setup, invitation and reset tokens described by each operation. Set `ORBITJOB_ORIGIN` to the exact configured Console origin. For an operation that requires a session, sign in and save its cookies to a private `cookies.txt` file. Before authenticated writes, read the CSRF token from `GET /api/v1/auth/session` using that cookie file and set `ORBITJOB_CSRF_TOKEN`. See the [account guide]', '账户接口使用账户会话，或各接口说明中的首次设置、邀请和密码重置令牌。将 `ORBITJOB_ORIGIN` 设为配置中的确切 Console 源地址。对于需要会话的接口，先登录，并将 Cookie 保存到私有的 `cookies.txt` 文件。执行需要认证的写入操作前，使用该 Cookie 文件读取 `GET /api/v1/auth/session` 返回的 CSRF token，并设置 `ORBITJOB_CSRF_TOKEN`。令牌交付和账户设置步骤见[账户指南]'],
  [' for token delivery and account setup.', '。'],
  ['Obtain a dedicated API key with the grants listed above from an administrator authorized to issue it. Set `ORBITJOB_API_KEY` to that key in your private terminal. Open **Administration → API keys → API connection details** for the API origin and selected workspace ID.', '向有权签发 API 密钥的管理员获取专用密钥，并确认其具备上方列出的授权。在私有终端中，将 `ORBITJOB_API_KEY` 设为该密钥。打开 **Administration → API keys → API connection details**，获取 API 地址和当前所选工作区的 ID。'],
  ['### Accept as an existing account', '### 使用已有账户接受邀请'],
  ['The preceding template is the anonymous new-account flow. To accept with an existing account, first sign in and keep its private cookie jar. Read its current CSRF token, then submit `request.json` containing the invitation `token`; an optional `username` must match the signed-in account. Do not submit another account\'s password to claim its membership.', '前一个模板适用于匿名创建新账户。已有账户接受邀请时，应先登录并保留私有 Cookie 文件。读取当前 CSRF token 后，提交包含邀请 `token` 的 `request.json`；若指定 `username`，必须与已登录账户一致。不得通过提交其他账户的密码获取其成员身份。'],
  ['Alternative: ', '其他认证方式：'],
  ['Use the authentication scheme declared in the contract.', '使用契约中声明的认证方式。'],
  ['array of ', '数组，元素类型为 '],
];

export function chineseReferenceText(markdown) {
  let inFence = false;
  return markdown.split('\n').map((line) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return line; }
    if (inFence) return line;
    let text = line;
    for (const [english, chinese] of [...labels].sort((a, b) => b[0].length - a[0].length)) text = text.replaceAll(english, chinese);
    text = text.replace(/^Required\. /, '必填。').replace(/^Optional\. /, '选填。');
    return text;
  }).join('\n');
}

export function remapChineseLinks(markdown, base) {
  // Translation files keep their English route/anchor IDs; localization changes
  // navigation targets only, never a code block, request URL or JSON field.
  let fence = false;
  return markdown.split('\n').map((line) => {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; return line; }
    if (fence) return line;
    return line.replace(/\]\(([^)]+)\)/g, (match, target) => {
      for (const prefix of new Set([base, '/orbitjob'])) {
        if (target === `${prefix}/openapi.json`) return `](${base}/openapi.json)`;
        if (target.startsWith(`${prefix}/docs/`) || target.startsWith(`${prefix}/api/`) || target.startsWith(`${prefix}/benchmarks/`)) return `](${base}/zh-cn/${target.slice(prefix.length + 1)})`;
      }
      return match;
    });
  }).join('\n');
}
