export function normalizeSiteOrigin(value) {
  const url = URL.parse(value);
  // Check the original syntax so URL normalization cannot erase a path or delimiter.
  if (!url || !/^https:\/\/[^/\\?#@\s\u0000-\u001f\u007f]+\/?$/i.test(value)) {
    throw new Error('SITE_ORIGIN must be an HTTPS origin without credentials, a path, a query, or a fragment');
  }
  return url.origin;
}

export const siteOrigin = normalizeSiteOrigin(process.env.SITE_ORIGIN ?? 'https://s3loy.github.io');

export function documentationSourceBranch(env = process.env) {
  const branch = env.CF_PAGES_BRANCH || env.GITHUB_REF_NAME;
  return branch === 'dev' ? 'dev' : 'main';
}

export function documentationSourceRef(env = process.env) {
  const sha = env.ORBITJOB_DOCS_SOURCE_SHA || env.CF_PAGES_COMMIT_SHA;
  if (!sha) return documentationSourceBranch(env);
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Documentation source must be a full commit SHA');
  return sha;
}

export function documentationBanner(locale = '', branch = documentationSourceBranch(), api = false) {
  if (branch !== 'dev') return undefined;
  const zh = locale === 'zh-cn';
  if (api) {
    return zh
      ? 'dev 开发分支的 API 参考。实际安装开放的接口以该环境的 /openapi.json 为准。'
      : 'Development API reference. Read /openapi.json from your installation for its enabled routes.';
  }
  return zh
    ? 'dev 开发分支文档。安装时，请使用与所选源码版本对应的 Chart 和组件镜像。'
    : 'Development documentation. Match the chart and component images to the source revision you install.';
}
