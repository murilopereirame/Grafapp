import type { GrafanaClient } from './client';
import { applyFieldConfig } from './fields';
import { longToSeries, parseFrame } from './frames';
import { formatInterval, parseDuration, pickInterval, resolveRange } from './time';
import { transform } from './transforms';
import type { Dashboard, DashboardVariable, DataSourceRef, Frame, Panel, Target, TimeRange, Variables } from './types';
import { ALL, applyVariableRegex, interpolate, interpolateDeep, parseCustomOptions } from './variables';

export interface PanelData {
  frames: Frame[];
  from: number;
  to: number;
  /** Per-query failures. Other queries on the panel may still have data. */
  errors: string[];
  skippedTransformations: string[];
}

export interface PanelRequest {
  client: GrafanaClient;
  dashboard: Dashboard;
  panel: Panel;
  range: TimeRange;
  variables: Variables;
  maxDataPoints: number;
}

/** Panel types that show no query results. */
export const STATIC_PANELS = new Set(['text', 'row', 'news', 'welcome', 'gettingstarted', 'dashlist', 'alertlist']);

const isMixed = (ref: DataSourceRef) => (typeof ref === 'string' ? ref : ref?.uid) === '-- Mixed --';
const isDashboardSource = (ref: DataSourceRef) => {
  const uid = typeof ref === 'string' ? ref : ref?.uid;
  return uid === '-- Dashboard --' || uid === 'dashboard';
};

export const allPanels = (dashboard: Dashboard): Panel[] => dashboard.panels.flatMap((p) => [p, ...(p.panels ?? [])]);

function resolvePanelRange(panel: Panel, range: TimeRange): { from: number; to: number } {
  let { from, to } = resolveRange(range);
  const own = parseDuration(panel.timeFrom);
  if (own) from = to - own;
  const shift = parseDuration(panel.timeShift);
  return shift ? { from: from - shift, to: to - shift } : { from, to };
}

export async function runPanel(request: PanelRequest, depth = 0): Promise<PanelData> {
  const { client, dashboard, panel, range } = request;
  const { from, to } = resolvePanelRange(panel, range);
  const empty: PanelData = { frames: [], from, to, errors: [], skippedTransformations: [] };
  if (STATIC_PANELS.has(panel.type)) return empty;

  let frames: Frame[];
  let errors: string[] = [];
  const firstTarget = panel.targets?.[0];

  if (isDashboardSource(panel.datasource) || (firstTarget && isDashboardSource(firstTarget.datasource))) {
    const source = allPanels(dashboard).find((p) => p.id === firstTarget?.panelId);
    if (!source || depth > 3) return { ...empty, errors: ['The panel this one reuses no longer exists.'] };
    const result = await runPanel({ ...request, panel: { ...source, transformations: firstTarget?.withTransforms ? source.transformations : [] } }, depth + 1);
    frames = result.frames;
    errors = result.errors;
  } else {
    ({ frames, errors } = await fetchFrames(request, from, to));
  }

  const { frames: transformed, skipped } = transform(frames, panel.transformations);
  return { from, to, errors, skippedTransformations: skipped, frames: applyFieldConfig(transformed, panel) };
}

async function fetchFrames({ client, dashboard, panel, variables, maxDataPoints }: PanelRequest, from: number, to: number) {
  const definitions = dashboard.templating?.list ?? [];
  const scoped: Variables = { ...variables, ...panel.scopedVars };
  const points = panel.maxDataPoints || maxDataPoints;
  const intervalText = panel.interval ? interpolate(panel.interval, { variables: scoped, definitions }) : '';
  const minInterval = parseDuration(intervalText.replace(/^[<>=\s]+/, '')) ?? 1000;
  const intervalMs = pickInterval(to - from, points, minInterval);
  const targets = (panel.targets ?? []).filter((t) => !t.hide || isExpression(t));
  if (targets.length === 0) return { frames: [], errors: [] };

  const seconds = Math.round((to - from) / 1000);
  const builtIns: Variables = {
    __from: [String(from)], __to: [String(to)], __dashboard: [dashboard.title], __timezone: [dashboard.timezone ?? 'browser'],
  };
  // The Prometheus and SQL back ends work these out themselves, and more precisely.
  const clientSide: Variables = { __interval: [formatInterval(intervalMs)], __interval_ms: [String(intervalMs)], __range: [`${seconds}s`], __range_s: [String(seconds)], __range_ms: [String(to - from)], __auto: [formatInterval(intervalMs)] };

  const queries = await Promise.all(targets.map(async (target) => {
    const rawRef = isExpression(target) ? { uid: '__expr__', type: '__expr__' } : target.datasource && !isMixed(target.datasource) && (isMixed(panel.datasource) || hasUid(target.datasource)) ? target.datasource : panel.datasource;
    const ref = interpolateRef(rawRef, scoped);
    const source = await client.resolveDataSource(ref);
    if (!source) throw new Error("This panel's data source no longer exists, or this account can't use it.");
    const serverSide = /prometheus|mysql|postgres|mssql|loki/.test(source.type);
    const ctx = { variables: { ...scoped, ...builtIns, ...(serverSide ? {} : clientSide) }, definitions, dsType: source.type };
    return {
      ...interpolateDeep(withoutHidden(target), ctx),
      refId: target.refId,
      hide: target.hide,
      datasource: { uid: source.uid, type: source.type },
      intervalMs,
      maxDataPoints: points,
      ...(source.type === 'prometheus' && !target.range && !target.instant ? { range: true } : {}),
      ...(/prometheus|loki/.test(source.type) ? { exemplar: false, utcOffsetSec: new Date().getTimezoneOffset() * -60 } : {}),
    };
  }));

  const response = await client.query(queries, from, to);
  const results: Record<string, any> = response?.results ?? {};
  const errors: string[] = [];
  if (!response?.results) errors.push(response?.message ?? 'The query failed.');
  const frames = targets.flatMap((target) => {
    const result = results[target.refId];
    if (result?.error) errors.push(result.error);
    if (target.hide) return [];
    return (result?.frames ?? []).map((f: any) => parseFrame(f, target.refId));
  });
  const wantsSeries = /^(timeseries|graph|state-timeline|status-history|stat|gauge|bargauge|trend|piechart)$/.test(panel.type);
  return { errors, frames: wantsSeries ? frames.flatMap((f: Frame) => (f.meta?.type === 'timeseries-long' ? longToSeries(f) : [f])) : frames };
}

const isExpression = (t: Target) => (typeof t.datasource === 'string' ? t.datasource : t.datasource?.uid ?? t.datasource?.type) === '__expr__';
const hasUid = (ref: DataSourceRef) => (typeof ref === 'string' ? !!ref : !!ref?.uid);

const withoutHidden = ({ datasource: _datasource, ...rest }: Target) => rest;

function interpolateRef(ref: DataSourceRef, variables: Variables): DataSourceRef {
  const apply = (text: string) => interpolate(text, { variables });
  if (typeof ref === 'string') return apply(ref);
  return ref?.uid ? { ...ref, uid: apply(ref.uid) } : ref;
}

/** Loads the choices for a dashboard variable. Returns the saved ones when its source can't be listed. */
export async function variableOptions(
  client: GrafanaClient, definition: DashboardVariable, variables: Variables, definitions: DashboardVariable[], range: TimeRange,
): Promise<{ text: string; value: string }[]> {
  const saved = (definition.options ?? [])
    .map((o) => ({ text: String(o.text), value: String(o.value) }))
    .filter((o) => o.value !== ALL && !o.value.startsWith('$__auto'));

  let options = saved;
  if (definition.type === 'custom') options = parseCustomOptions(String(definition.query ?? ''));
  else if (definition.type === 'interval') options = String(definition.query ?? '').split(',').map((v) => ({ text: v.trim(), value: v.trim() })).filter((o) => o.value);
  else if (definition.type === 'datasource') {
    const { dataSources } = await client.settings();
    options = applyVariableRegex(dataSources.filter((d) => d.type === definition.query).map((d) => d.name), definition.regex)
      .map((o) => ({ text: o.text, value: dataSources.find((d) => d.name === o.value)?.uid ?? o.value }));
  } else if (definition.type === 'query') {
    const values = await queryValues(client, definition, variables, definitions, range).catch(() => null);
    if (values) options = sortOptions(applyVariableRegex(values, definition.regex), definition.sort);
  }
  return definition.includeAll ? [{ text: 'All', value: ALL }, ...options] : options;
}

function sortOptions(options: { text: string; value: string }[], sort = 0) {
  if (!sort) return options;
  const sorted = [...options].sort((a, b) =>
    sort === 3 || sort === 4 ? parseFloat(a.text.replace(/^\D+/, '')) - parseFloat(b.text.replace(/^\D+/, ''))
      : a.text.localeCompare(b.text, undefined, { numeric: sort >= 7, sensitivity: sort >= 5 ? 'base' : 'variant' }));
  return sort % 2 === 0 ? sorted.reverse() : sorted;
}

async function queryValues(client: GrafanaClient, definition: DashboardVariable, variables: Variables, definitions: DashboardVariable[], range: TimeRange): Promise<string[] | null> {
  const source = await client.resolveDataSource(interpolateRef(definition.datasource, variables));
  if (!source) return null;
  const { from, to } = resolveRange(range);
  const { query } = definition;
  const text = interpolate(typeof query === 'string' ? query : (query?.query ?? query?.rawSql ?? query?.expr ?? definition.definition ?? ''), { variables, definitions, dsType: source.type });

  if (/prometheus|loki/.test(source.type)) {
    const loki = source.type === 'loki';
    const prefix = loki ? '' : 'api/v1/';
    const window = loki ? `start=${from}000000&end=${to}000000` : `start=${Math.floor(from / 1000)}&end=${Math.ceil(to / 1000)}`;
    const labelValues = /^label_values\((?:([\s\S]+),\s*)?([\w.:-]+)\s*\)\s*$/.exec(text.trim());
    const structured = loki && typeof query === 'object' && query?.label ? [null, interpolate(query.stream ?? '', { variables, definitions, dsType: 'loki' }), query.label] : null;
    const match = labelValues ?? structured;
    if (match) {
      const selector = match[1] ? `&${loki ? 'query' : 'match[]'}=${encodeURIComponent(match[1])}` : '';
      const result = await client.resource(source.uid, `${prefix}label/${encodeURIComponent(match[2]!)}/values?${window}${selector}`);
      return (result?.data ?? []).map(String);
    }
    if (/^label_names\(/.test(text)) return ((await client.resource(source.uid, `${prefix}labels?${window}`))?.data ?? []).map(String);
    const metrics = /^metrics\((.*)\)$/.exec(text.trim());
    if (metrics) {
      const names: string[] = (await client.resource(source.uid, `${prefix}label/__name__/values?${window}`))?.data ?? [];
      return names.filter((n) => new RegExp(metrics[1] || '.*').test(n));
    }
    const result = /^query_result\(([\s\S]*)\)$/.exec(text.trim());
    if (result && !loki) {
      const response = await client.query([{ refId: 'A', datasource: { uid: source.uid, type: source.type }, expr: result[1], instant: true, format: 'time_series', intervalMs: 60_000, maxDataPoints: 1 }], from, to);
      return (response?.results?.A?.frames ?? []).map((f: any) => parseFrame(f, 'A')).map((frame: Frame) => {
        const value = frame.fields.find((f) => f.type === 'number');
        const { __name__: name = '', ...labels } = value?.labels ?? {};
        return `${name}{${Object.entries(labels).map(([k, v]) => `${k}="${v}"`).join(',')}} ${value?.values[0]}`;
      });
    }
    return null;
  }
  if (/mysql|postgres|mssql/.test(source.type)) {
    const response = await client.query([{ refId: 'A', datasource: { uid: source.uid, type: source.type }, rawSql: text, format: 'table' }], from, to);
    if (response?.results?.A?.error) return null;
    const frame = parseFrame(response?.results?.A?.frames?.[0], 'A');
    const column = frame.fields.find((f) => f.name === '__value') ?? frame.fields[0];
    return column ? [...new Set(column.values.map(String))] : null;
  }
  return null;
}
