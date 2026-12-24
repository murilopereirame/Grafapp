import { describe, expect, it } from 'vitest';

import { cloudUrl, normalizeUrl } from '@/grafana/client';
import { applyFieldConfig, display, displayText } from '@/grafana/fields';
import { flattenPanels, layoutCards, layoutPanels } from '@/grafana/layout';
import { reduceField } from '@/grafana/reduce';
import { summarize } from '@/grafana/summary';
import { parseDuration, parseTime, pickInterval, resolveRange } from '@/grafana/time';
import { transform } from '@/grafana/transforms';
import type { Dashboard, Field, Frame, Panel } from '@/grafana/types';
import { formatUnit, joinFormatted } from '@/grafana/units';
import { ALL, applyVariableRegex, initialVariables, interpolate, parseCustomOptions } from '@/grafana/variables';

const unit = (v: number, u?: string, d?: number) => joinFormatted(formatUnit(v, u, d));
const num = (name: string, values: (number | null)[], extra: Partial<Field> = {}): Field => ({ name, type: 'number', config: {}, values, ...extra });
const time = (values: number[]): Field => ({ name: 'Time', type: 'time', config: {}, values });
const frame = (fields: Field[], extra: Partial<Frame> = {}): Frame => ({ fields, length: fields[0]?.values.length ?? 0, ...extra });

describe('addresses', () => {
  it('uses http for private hosts and https for the rest', () => {
    expect(normalizeUrl('192.168.1.10:3000')).toBe('http://192.168.1.10:3000');
    expect(normalizeUrl('nas.local:3000/')).toBe('http://nas.local:3000');
    expect(normalizeUrl('grafana:3000')).toBe('http://grafana:3000');
    expect(normalizeUrl('grafana.example.com')).toBe('https://grafana.example.com');
    expect(normalizeUrl('https://example.com/grafana/')).toBe('https://example.com/grafana');
  });
  it('strips pasted page paths', () => {
    expect(normalizeUrl('https://example.com/grafana/d/abc/title?orgId=1')).toBe('https://example.com/grafana');
    expect(normalizeUrl('https://example.com/login')).toBe('https://example.com');
  });
  it('builds Grafana Cloud addresses', () => {
    expect(cloudUrl('MyStack')).toBe('https://mystack.grafana.net');
    expect(cloudUrl('https://mystack.grafana.net/d/x')).toBe('https://mystack.grafana.net');
  });
});

describe('time', () => {
  const now = new Date(2026, 11, 24, 10, 30, 15).getTime();
  it('resolves relative and rounded times', () => {
    expect(parseTime('now-6h', now)).toBe(now - 6 * 3_600_000);
    expect(parseTime('now/d', now)).toBe(new Date(2026, 11, 24).getTime());
    expect(parseTime('now/d', now, true)).toBe(new Date(2026, 11, 25).getTime() - 1);
    expect(parseTime('now-1d/d', now)).toBe(new Date(2026, 11, 23).getTime());
    expect(parseTime('now/w', now)).toBe(new Date(2026, 11, 21).getTime());
    expect(parseTime('1700000000000', now)).toBe(1700000000000);
  });
  it('always returns a forward range', () => {
    const range = resolveRange({ from: 'now', to: 'now' }, now);
    expect(range.from).toBeLessThan(range.to);
  });
  it('parses durations and picks round intervals', () => {
    expect(parseDuration('1h30m')).toBe(5_400_000);
    expect(parseDuration('soon')).toBeNull();
    expect(pickInterval(3_600_000, 300)).toBe(10_000);
    expect(pickInterval(3_600_000, 300, 60_000)).toBe(60_000);
  });
});

describe('units', () => {
  it.each([
    [1536, 'bytes', '1.5 KiB'], [1500, 'decbytes', '1.5 kB'], [2_500_000, 'Bps', '2.5 MB/s'], [0.256, 'percentunit', '25.6%'],
    [42.123, 'percent', '42.1%'], [1500, 'ms', '1.5 s'], [90, 's', '1.5 mins'], [3600, 's', '1 hour'], [850, 'watt', '850 W'], [1.2, 'kwatt', '1.2 kW'],
    [21.5, 'celsius', '21.5 °C'], [1_250_000, 'short', '1.25 Mil'], [12.5, 'currencyEUR', '€12.5'], [3, 'suffix: pcs', '3 pcs'], [93_784, 'dtdurations', '1d 02:03:04'], [7, 'widgets', '7 widgets'],
  ])('%s %s is %s', (value, id, text) => expect(unit(value, id)).toBe(text));
  it('honours decimals', () => expect(unit(3.14159, 'none', 1)).toBe('3.1'));
});

describe('variables', () => {
  const host = { name: 'host', type: 'custom', multi: true, includeAll: true, options: [{ text: 'a', value: 'a.b' }, { text: 'c', value: 'c' }] };
  it('formats for the data source', () => {
    const variables = { host: ['a.b', 'c'] };
    expect(interpolate('up{host=~"$host"}', { variables, definitions: [host], dsType: 'prometheus' })).toBe('up{host=~"(a\\\\.b|c)"}');
    expect(interpolate('IN ($host)', { variables, definitions: [host], dsType: 'grafana-postgresql-datasource' })).toBe("IN ('a.b','c')");
    expect(interpolate('${host:csv} [[host]]', { variables: { host: ['c'] } })).toBe('c c');
  });
  it('leaves unknown names alone', () => expect(interpolate('rate(x[$__rate_interval])', { variables: {} })).toBe('rate(x[$__rate_interval])'));
  it('expands All', () => {
    expect(interpolate('$host', { variables: { host: [ALL] }, definitions: [host], dsType: 'influxdb' })).toBe('(a\\.b|c)');
    expect(interpolate('$x', { variables: { x: [ALL] }, definitions: [{ name: 'x', type: 'query', includeAll: true }], dsType: 'prometheus' })).toBe('.*');
    expect(interpolate('$x', { variables: { x: [ALL] }, definitions: [{ name: 'x', type: 'query', allValue: '.+' }], dsType: 'prometheus' })).toBe('.+');
  });
  it('reads starting values and options', () => {
    expect(initialVariables([{ name: 'a', type: 'custom', query: 'x,y', current: {} }])).toEqual({ a: ['x'] });
    expect(parseCustomOptions('One : 1, b\\,c')).toEqual([{ text: 'One', value: '1' }, { text: 'b,c', value: 'b,c' }]);
    expect(applyVariableRegex(['node-1:9100', 'node-2:9100'], '/(.*):/')).toEqual([{ text: 'node-1', value: 'node-1' }, { text: 'node-2', value: 'node-2' }]);
  });
});

describe('fields', () => {
  const steps = [{ color: 'green', value: null }, { color: 'red', value: 80 }];
  it('maps values and picks threshold colors', () => {
    const field = num('up', [1], { config: { mappings: [{ type: 'value', options: { 1: { text: 'Up', color: 'blue' } } }], thresholds: { steps } } });
    expect(displayText(1, field)).toBe('Up');
    expect(display(1, field).color).toBe('#5794F2');
    expect(display(90, field).color).toBe('#F2495C');
    expect(displayText(null, field)).toBe('No data');
  });
  it('applies overrides by name', () => {
    const panel: Panel = { id: 1, type: 'timeseries', fieldConfig: { defaults: { unit: 'short' }, overrides: [{ matcher: { id: 'byName', options: 'b' }, properties: [{ id: 'unit', value: 'bytes' }, { id: 'custom.lineWidth', value: 3 }] }] } };
    const [result] = applyFieldConfig([frame([num('a', [1]), num('b', [1])])], panel);
    expect(result.fields.map((f) => f.config.unit)).toEqual(['short', 'bytes']);
    expect(result.fields[1].config.custom?.lineWidth).toBe(3);
    expect(result.fields[0].config.custom?.lineWidth).toBeUndefined();
  });
  it('names a lone label by its value', () => {
    const frames = ['a', 'b'].map((h) => frame([time([1]), num('Value', [1], { labels: { host: h } })]));
    expect(summarize(frames).map((i) => i.title)).toEqual(['a', 'b']);
  });
});

describe('reducers', () => {
  const field = num('x', [1, 5, null, 3, null]);
  it.each([['lastNotNull', 3], ['last', null], ['mean', 3], ['max', 5], ['min', 1], ['sum', 9], ['delta', 7], ['range', 4]])('%s', (id, expected) =>
    expect(reduceField(field, id)).toBe(expected));
});

describe('transformations', () => {
  const table = frame([{ name: 'host', type: 'string', config: {}, values: ['a', 'b'] }, num('cpu', [2, 1])], { refId: 'A' });
  it('organizes, sorts, and limits', () => {
    const { frames, skipped } = transform([table], [
      { id: 'sortBy', options: { sort: [{ field: 'cpu' }] } },
      { id: 'organize', options: { renameByName: { cpu: 'CPU' }, indexByName: { cpu: 0, host: 1 } } },
      { id: 'limit', options: { limitField: 1 } },
      { id: 'heatmap' },
    ]);
    expect(frames[0].fields.map((f) => [f.config.displayName ?? f.name, f.values])).toEqual([['CPU', [1]], ['host', ['b']]]);
    expect(skipped).toEqual(['heatmap']);
  });
  it('joins on time', () => {
    const { frames } = transform([frame([time([1, 2]), num('a', [1, 2])]), frame([time([2, 3]), num('b', [5, 6])])], [{ id: 'joinByField', options: {} }]);
    expect(frames[0].fields.map((f) => f.values)).toEqual([[1, 2, 3], [1, 2, null], [null, 5, 6]]);
  });
  it('merges tables on shared columns', () => {
    const other = frame([{ name: 'host', type: 'string', config: {}, values: ['b', 'a'] }, num('mem', [9, 8])], { refId: 'B' });
    const { frames } = transform([table, other], [{ id: 'merge' }]);
    expect(frames[0].fields.map((f) => f.values)).toEqual([['a', 'b'], [2, 1], [8, 9]]);
  });
});

describe('layout', () => {
  const panel = (id: number, x: number, y: number, w: number, h: number, extra: Partial<Panel> = {}): Panel => ({ id, type: 'timeseries', gridPos: { x, y, w, h }, ...extra });
  const dashboard = (panels: Panel[]): Dashboard => ({ uid: 'd', title: 'D', panels, templating: { list: [] } });
  it('repeats panels and pushes later ones down', () => {
    const flat = flattenPanels(dashboard([panel(1, 0, 0, 24, 4, { repeat: 'host', repeatDirection: 'v' }), panel(2, 0, 4, 24, 4)]), { host: ['a', 'b', 'c'] });
    expect(flat.map((p) => p.gridPos!.y)).toEqual([0, 4, 8, 12]);
    expect(flat[1].scopedVars).toEqual({ host: ['b'] });
  });
  it('opens a collapsed row without overlapping what follows', () => {
    const d = dashboard([{ id: 9, type: 'row', collapsed: true, gridPos: { x: 0, y: 0, w: 24, h: 1 }, panels: [panel(1, 0, 1, 24, 6)] }, { id: 10, type: 'row', collapsed: false, gridPos: { x: 0, y: 1, w: 24, h: 1 } }, panel(2, 0, 2, 24, 4)]);
    expect(flattenPanels(d, {}).map((p) => p.id)).toEqual([9, 10, 2]);
    const open = flattenPanels(d, {}, new Set([9]));
    expect(open.map((p) => [p.id, p.gridPos!.y])).toEqual([[9, 0], [1, 1], [10, 7], [2, 8]]);
    const closed = flattenPanels(d, {}, new Set([10]));
    expect(closed.map((p) => p.id)).toEqual([9, 10]);
  });
  it('never overlaps, at any width', () => {
    const panels = [panel(1, 0, 0, 6, 4, { type: 'stat' }), panel(2, 6, 0, 6, 4, { type: 'stat' }), panel(3, 12, 0, 6, 4, { type: 'stat' }), panel(4, 0, 4, 24, 8)];
    const cards = (['small', 'wide', 'large', 'small', 'small', 'wide'] as const).map((size, i) => ({ id: String(i), size }));
    for (const width of [360, 820, 1400]) {
      for (const { placed } of [layoutPanels(panels, width), layoutCards(cards, width)] as { placed: { x: number; y: number; width: number; height: number }[] }[]) {
        placed.forEach((a, i) => placed.slice(i + 1).forEach((b) => {
          expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false);
        }));
        expect(Math.max(...placed.map((p) => p.x + p.width))).toBeLessThanOrEqual(width + 0.01);
      }
    }
  });
});
