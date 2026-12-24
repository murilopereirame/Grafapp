import type { DashboardVariable, Variables } from './types';

export const ALL = '$__all';

const PATTERN = /\$(\w+)|\[\[(\w+?)(?::(\w+))?\]\]|\$\{(\w+)(?:\.([^:^}]+))?(?::([^}]+))?\}/g;

const escapeRegex = (s: string) => s.replace(/[\\^$*+?.()|[\]{}/]/g, '\\$&');

export function formatValues(values: string[], format: string, name: string): string {
  const single = values.length === 1;
  switch (format) {
    case 'raw':
    case 'csv':
      return values.join(',');
    case 'pipe':
      return values.join('|');
    case 'regex':
      return single ? escapeRegex(values[0]) : `(${values.map(escapeRegex).join('|')})`;
    case 'promregex': {
      // Backslashes are doubled because the value sits inside a quoted PromQL string.
      const escaped = values.map((v) => escapeRegex(v).replace(/\\\//g, '/').replace(/\\/g, '\\\\'));
      return single ? escaped[0] : `(${escaped.join('|')})`;
    }
    case 'glob':
      return single ? values[0] : `{${values.join(',')}}`;
    case 'json':
      return JSON.stringify(single ? values[0] : values);
    case 'singlequote':
      return values.map((v) => `'${v.replace(/'/g, "\\'")}'`).join(',');
    case 'doublequote':
      return values.map((v) => `"${v.replace(/"/g, '\\"')}"`).join(',');
    case 'sqlstring':
      return values.map((v) => `'${v.replace(/'/g, "''")}'`).join(',');
    case 'lucene':
      return single ? values[0].replace(/([+\-=&|><!(){}[\]^"~*?:\\/ ])/g, '\\$1') : `(${values.map((v) => `"${v.replace(/(["\\])/g, '\\$1')}"`).join(' OR ')})`;
    case 'percentencode':
      return encodeURIComponent(single ? values[0] : `{${values.join(',')}}`);
    case 'queryparam':
      return values.map((v) => `var-${name}=${encodeURIComponent(v)}`).join('&');
    case 'distributed':
      return values.map((v, i) => (i === 0 ? v : `${name}=${v}`)).join(',');
    default:
      return values.join(',');
  }
}

/** The format Grafana's own data source plugins use when a query doesn't name one. */
export function defaultFormat(dsType: string | undefined, variable: DashboardVariable | undefined): string {
  const multi = !!(variable?.multi || variable?.includeAll);
  if (!dsType) return 'glob';
  if (/prometheus|loki|mimir/.test(dsType)) return multi ? 'promregex' : 'raw';
  if (/mysql|postgres|mssql|sql|clickhouse|timescale/i.test(dsType)) return multi ? 'sqlstring' : 'raw';
  if (/elasticsearch|opensearch/.test(dsType)) return 'lucene';
  if (/influx/.test(dsType)) return multi ? 'regex' : 'raw';
  return 'glob';
}

export interface InterpolateContext {
  variables: Variables;
  definitions?: DashboardVariable[];
  dsType?: string;
  /** Used when the text doesn't name a format. Defaults to what the data source expects. */
  format?: string;
}

/** Replaces `$var`, `${var:format}`, and `[[var]]`. Unknown names, such as `$__interval`, are left alone. */
export function interpolate(text: string, ctx: InterpolateContext): string {
  if (!text || !/[$[]/.test(text)) return text;
  return text.replace(PATTERN, (match, plain, square, squareFormat, braced, _path, bracedFormat) => {
    const name: string = plain ?? square ?? braced;
    const values = ctx.variables[name];
    if (!values) return match;
    const definition = ctx.definitions?.find((d) => d.name === name);
    const format: string = squareFormat ?? bracedFormat ?? ctx.format ?? defaultFormat(ctx.dsType, definition);
    if (format === 'text') return values.includes(ALL) ? 'All' : values.join(' + ');

    if (values.includes(ALL)) {
      if (definition?.allValue) return definition.allValue;
      const options = concreteOptions(definition);
      if (options.length > 0) return formatValues(options, format, name);
      return ctx.dsType && /prometheus|loki|influx/.test(ctx.dsType) ? '.*' : '*';
    }
    if (values.length === 0) return '';
    return formatValues(values, format, name);
  });
}

export function interpolateDeep<T>(value: T, ctx: InterpolateContext): T {
  if (typeof value === 'string') return interpolate(value, ctx) as T;
  if (Array.isArray(value)) return value.map((v) => interpolateDeep(v, ctx)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, interpolateDeep(v, ctx)])) as T;
  }
  return value;
}

const asArray = (value: string | string[] | undefined | null): string[] =>
  value == null ? [] : (Array.isArray(value) ? value : [value]).map(String);

export function concreteOptions(definition: DashboardVariable | undefined): string[] {
  return (definition?.options ?? []).flatMap((o) => asArray(o.value)).filter((v) => v !== ALL && v !== '');
}

/** Splits a custom variable's query on unescaped commas; each item may be `text : value`. */
export function parseCustomOptions(query: string): { text: string; value: string }[] {
  return (query.match(/(?:\\,|[^,])+/g) ?? []).map((item) => {
    const text = item.replace(/\\,/g, ',').trim();
    const pair = /^\s*(.+)\s:\s(.+)$/.exec(text);
    return pair ? { text: pair[1].trim(), value: pair[2].trim() } : { text, value: text };
  });
}

/** Starting values for a dashboard's variables, as saved in the dashboard. */
export function initialVariables(definitions: DashboardVariable[] = []): Variables {
  const result: Variables = {};
  for (const def of definitions) {
    let values = asArray(def.current?.value);
    if (values.length === 0 || (values.length === 1 && values[0] === '')) {
      if (def.type === 'constant' || def.type === 'textbox') values = asArray(def.query);
      else if (def.type === 'custom') values = parseCustomOptions(String(def.query ?? '')).slice(0, 1).map((o) => o.value);
      else if (def.type === 'interval') values = String(def.query ?? '1m').split(',').slice(0, 1);
      else if (def.includeAll) values = [ALL];
    }
    if (def.type === 'interval' && values[0]?.startsWith('$__auto')) values = ['$__interval'];
    if (def.type === 'adhoc' || def.type === 'groupby') continue;
    result[def.name] = values;
  }
  return result;
}

/** Applies a variable's regex to an option, following Grafana's capture-group rules. */
export function applyVariableRegex(options: string[], regex: string | undefined): { text: string; value: string }[] {
  if (!regex) return options.map((o) => ({ text: o, value: o }));
  const parts = /^\/(.*)\/([gimsuy]*)$/s.exec(regex);
  let pattern: RegExp;
  try {
    pattern = new RegExp(parts ? parts[1] : regex, (parts?.[2] ?? '').replace('g', ''));
  } catch {
    return options.map((o) => ({ text: o, value: o }));
  }
  const seen = new Set<string>();
  const result: { text: string; value: string }[] = [];
  for (const option of options) {
    const match = pattern.exec(option);
    if (!match) continue;
    const value = match.groups?.value ?? match.groups?.text ?? match[1] ?? match[0];
    const text = match.groups?.text ?? value;
    if (!seen.has(value)) {
      seen.add(value);
      result.push({ text, value });
    }
  }
  return result;
}
