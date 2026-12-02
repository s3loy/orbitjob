import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { schemaConstraints } from './schema-constraints.mjs';
import { alignHeadingIDs } from './translation.mjs';
import { documentationBanner, documentationSourceBranch, documentationSourceRef } from './site-config.mjs';
const cell = value => String(value ?? '').replaceAll('|','\\|').replaceAll('\n',' ');

export async function generateConfiguration({ repo, output, base, locale = '', sourceRef = documentationSourceRef(), sourceBranch = documentationSourceBranch(), englishOutput = path.join(repo, 'site/src/content/docs/generated') }) {
  const zh = locale === 'zh-cn';
  const pages = [];
  async function write(id,title,body) {
    if (zh) {
      const englishFile = path.join(englishOutput, `${id}.md`);
      const english = (await readFile(englishFile, 'utf8')).replace(/^---\n[\s\S]*?\n---\n/, '').trim();
      let fence = false;
      body = body.split('\n').map(line => {
        if (line.startsWith('```')) { fence = !fence; return line; }
        if (fence) return line;
        return line
          .replace('| Value | Chart default |', '| 配置项 | Chart 默认值 |')
          .replace('## Complete values', '## 完整配置值')
          .replace(' · namespace-scoped ', ' · 命名空间级资源 ')
          .replace('Required means required within the containing object. Admission and reconciliation enforce additional semantic and permission checks. Read the [workload resource reference]', '必填表示该字段在所属对象中必填。准入与协调过程还会执行语义和权限检查。编写定义前，请阅读[工作负载资源参考]')
          .replace(' before authoring definitions. Run resources are normally created through the authorized trigger API.', '。执行资源通常由经过授权的触发 API 创建。')
          .replace('| Field | Type | Required | Constraint or description |', '| 字段 | 类型 | 必填 | 约束或说明 |')
          .replaceAll('| Yes |', '| 是 |').replaceAll('| No |', '| 否 |')
          .replace('## Complete distributed schema', '## 完整分发 Schema')
          .replace('[Source CRD]', '[源 CRD]');
      }).join('\n');
      body = alignHeadingIDs(english, body);
      title = title === 'Helm values' ? 'Helm 配置值' : title.replace(' schema', ' 资源 Schema');
    }
    const file = path.join(output,`${id}.md`);
    await mkdir(path.dirname(file),{recursive:true});
    const banner = documentationBanner(locale, sourceBranch);
    await writeFile(file,`---\ntitle: ${JSON.stringify(title)}\nslug: ${zh ? 'zh-cn/' : ''}docs/${id}\n${banner ? `banner: ${JSON.stringify({ content: banner })}\n` : ''}---\n\n${body}\n`);
    pages.push({route:`${base}/docs/${id}/`,title});
  }
  const chart = parse(await readFile(path.join(repo,'charts/orbitjob/values.yaml'),'utf8'));
  let rows = '';
  function values(value,prefix='') {
    for (const [name,item] of Object.entries(value)) {
      const key = prefix ? `${prefix}.${name}` : name;
      if (item && typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length) values(item,key);
      else rows += `| \`${key}\` | \`${cell(JSON.stringify(item))}\` |\n`;
    }
  }
  values(chart);
  const configuration = `${base}/docs/reference/configuration/`;
  const installation = `${base}/docs/setup/installation/`;
  const helmIntro = zh
    ? `下表列出当前 Chart 版本的默认值。按实际环境填写镜像地址、Secret 等设置，安装时检查数据库连通性、存储和网络访问。操作步骤见[配置参考](${configuration})和[安装指南](${installation})。`
    : `These are the defaults for this chart version. Supply installation-specific settings such as image references and Secrets, then check database connectivity, storage and network access during installation. See [configuration](${configuration}) and [installation](${installation}).`;
  await write('reference/helm-values','Helm values', helmIntro+'\n\n| Value | Chart default |\n| --- | --- |\n'+rows+'\n## Complete values\n\n```yaml\n'+stringify(chart)+'```');
  function fieldType(field) {
    if (field.type === 'array') return `${zh ? '数组，元素类型为 ' : 'array of '}${fieldType(field.items || {})}`;
    return [field.type, field.format].filter(Boolean).join(' / ');
  }

  function fieldDescription(field) {
    const parts = [field.description, schemaConstraints(field, zh)];
    const itemConstraints = field.items && schemaConstraints(field.items, zh);
    if (itemConstraints) parts.push(`${zh ? '元素约束' : 'Item constraints'} · ${itemConstraints}`);
    const mapValues = field.additionalProperties;
    if (mapValues?.type) parts.push(`${zh ? '映射值类型' : 'Map value type'} ${fieldType(mapValues)}${zh ? '。' : '.'} ${schemaConstraints(mapValues, zh)}`.trimEnd());
    for (const validation of field['x-kubernetes-validations'] || []) {
      if (zh && validation.message === 'Only cpu, memory and ephemeral-storage are supported') parts.push('仅支持 `cpu`、`memory` 和 `ephemeral-storage`。');
      else if (validation.message) parts.push(`${validation.message}.`);
    }
    return parts.filter(Boolean).join(' ');
  }

  for (const resource of ['scheduledjobs','jobruns','workflowjobs','workflowruns']) {
    const source = `charts/orbitjob/crds/workloads.orbitjob.io_${resource}.yaml`;
    const crd = parse(await readFile(path.join(repo,source),'utf8'));
    const version = crd.spec.versions.find(version=>version.name==='v1alpha1');
    let fields = '';
    function schema(value,prefix='') {
      for (const [name,item] of Object.entries(value.properties || {})) {
        const key = prefix ? `${prefix}.${name}` : name;
        fields += `| \`${key}\` | ${cell(fieldType(item))} | ${value.required?.includes(name) ? 'Yes' : 'No'} | ${cell(fieldDescription(item))} |\n`;
        schema(item,key);
        if (item.items) schema(item.items,`${key}[]`);
      }
    }
    schema(version.schema.openAPIV3Schema);
    const kind=crd.spec.names.kind;
    await write(`reference/kubernetes/${resource}`,kind+' schema', `\`workloads.orbitjob.io/v1alpha1\` · namespace-scoped \`${resource}\`.\n\nRequired means required within the containing object. Admission and reconciliation enforce additional semantic and permission checks. Read the [workload resource reference](${base}/docs/reference/workload-resources/) before authoring definitions. Run resources are normally created through the authorized trigger API.\n\n| Field | Type | Required | Constraint or description |\n| --- | --- | --- | --- |\n${fields}\n## Complete distributed schema\n\n\`\`\`yaml\n${stringify(version.schema.openAPIV3Schema)}\`\`\`\n\n[Source CRD](https://github.com/s3loy/orbitjob/blob/${sourceRef}/${source})`);
  }
  return pages;
}
