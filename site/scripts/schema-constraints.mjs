export function schemaConstraints(schema, zh = false) {
  const labels = zh
    ? { default: '默认值', minimum: '最小值', maximum: '最大值', minLength: '最短长度', maxLength: '最长长度', minItems: '最少元素数', maxItems: '最多元素数', pattern: '匹配模式' }
    : { default: 'Default', minimum: 'Minimum', maximum: 'Maximum', minLength: 'Minimum length', maxLength: 'Maximum length', minItems: 'Minimum items', maxItems: 'Maximum items', pattern: 'Pattern' };
  const parts = [];
  const literal = value => `\`${JSON.stringify(value)}\``;
  for (const [key, label] of Object.entries(labels)) {
    if (schema[key] !== undefined) parts.push(`${label} ${literal(schema[key])}`);
  }
  if (schema.enum) parts.push(`${zh ? '允许值' : 'Allowed values'} ${schema.enum.map(literal).join(', ')}`);
  if (schema.nullable) parts.push(zh ? '可为 `null`' : 'Allows `null`');
  if (schema.anyOf) {
    const supported = new Set([...Object.keys(labels), 'enum', 'nullable', 'anyOf']);
    const alternatives = schema.anyOf.map(branch => {
      const displayed = branch.type === schema.type
        ? Object.fromEntries(Object.entries(branch).filter(([key]) => key !== 'type')) : branch;
      const text = Object.keys(displayed).every(key => supported.has(key))
        ? schemaConstraints(displayed, zh).replace(/[。.]$/, '') : '';
      return text ? `(${text})` : literal(branch);
    });
    parts.push(`${zh ? '至少满足一项：' : 'At least one of: '}${alternatives.join(zh ? ' 或 ' : ' or ')}`);
  }
  return parts.length ? parts.join(zh ? '。' : '. ') + (zh ? '。' : '.') : '';
}
