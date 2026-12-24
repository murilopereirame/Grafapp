/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';

import type { PanelData } from '@/grafana/query';
import type { Field, Panel } from '@/grafana/types';
import { type Drawing, drawPanel, type Mark } from '@/widgets/drawing';
import type { IosWidgetData } from '@/widgets/types';

const [from, to] = [Date.UTC(2026, 0, 1, 0), Date.UTC(2026, 0, 1, 6)];
const times = Array.from({ length: 361 }, (_, i) => from + i * 60_000);
const panelOf = (type: string): Panel => ({ id: 1, type, title: 'Panel' } as Panel);
const field = (name: string, values: unknown[], type: Field['type'] = 'number', config: Field['config'] = {}): Field => ({ name, type, config, values });
const dataOf = (...fields: Field[]): PanelData => ({ from, to, errors: [], skippedTransformations: [], frames: [{ refId: 'A', fields, length: fields[0].values.length }] });
const marks = <T extends Mark['op']>(drawing: Drawing, op: T) => drawing.marks.filter((m): m is Extract<Mark, { op: T }> => m.op === op);

describe('widget drawings', () => {
  it('draws time series with an axis, and keeps peaks when it leaves out points', () => {
    const values = times.map((_, i) => (i === 200 ? 100 : 10));
    const drawing = drawPanel(panelOf('timeseries'), dataOf(field('Time', times, 'time'), field('load', values)));
    const line = marks(drawing, 'line').find((m) => m.color !== 'grid')!;
    expect(line.points.length).toBeLessThanOrEqual(200);
    expect(line.points.every((p) => p >= 0 && p <= 1)).toBe(true);
    const heights = line.points.filter((_, i) => i % 2 === 1);
    expect(Math.min(...heights)).toBe(0);
    expect(marks(drawing, 'text').filter((t) => t.group === 'left').length).toBeGreaterThan(1);
    expect(marks(drawing, 'text').filter((t) => t.group === 'x').length).toBeGreaterThan(1);
  });

  it('breaks the line where data is missing, and names several series', () => {
    const gap = times.map((_, i) => (i > 100 && i < 200 ? null : i));
    const drawing = drawPanel(panelOf('timeseries'), dataOf(field('Time', times, 'time'), field('a', gap), field('b', times.map(() => 5))));
    expect(marks(drawing, 'line').filter((m) => m.color !== 'grid')).toHaveLength(3);
    expect(marks(drawing, 'legend')[0].items.map((i) => i.text)).toEqual(['a', 'b']);
  });

  it('fills gauges by their value', () => {
    const [track, value] = marks(drawPanel(panelOf('gauge'), dataOf(field('used', [50], 'number', { unit: 'percent' }))), 'arc');
    expect((value.to - value.from) / (track.to - track.from)).toBeCloseTo(0.5, 2);
    expect(track.text).toBe('50%');
  });

  it('shows shares in pies and rows in tables', () => {
    const shares = dataOf(field('a', [30]), field('b', [10]));
    expect(marks(drawPanel(panelOf('piechart'), shares), 'legend')[0].items.map((i) => i.text)).toEqual(['a 75%', 'b 25%']);
    const table = dataOf(field('host', ['nas', 'router'], 'string'), field('load', [1, 2]));
    expect(marks(drawPanel(panelOf('table'), table), 'list')[0].items.map((i) => [i.text, i.value])).toEqual([['nas', '1'], ['router', '2']]);
  });

  it('says so when there is nothing to draw', () => {
    const drawing = drawPanel(panelOf('timeseries'), { from, to, frames: [], errors: [], skippedTransformations: [] });
    expect(marks(drawing, 'text')[0].text).toBe('No data');
  });
});

describe('the script that refreshes iOS widgets without the app', () => {
  let script = '';
  beforeAll(() => {
    const file = path.join(mkdtempSync(path.join(tmpdir(), 'grafapp-')), 'refresh.js');
    execFileSync('node', ['scripts/build-widget-refresh.mjs', file]);
    script = readFileSync(file, 'utf8');
  });

  type Answer = (url: string, headers: Record<string, string>) => [number, unknown] | null;

  /** Runs the script like WidgetsRefresh.swift does: with `__send`, and nothing else that a browser or Node offers. */
  const refresh = (answer: Answer, previous = '') => new Promise<{ data: IosWidgetData; problem: string | null }>((resolve) => {
    const context = vm.createContext({
      __send(json: string, done: (error: string | null, status: number, type: string, body: string) => void) {
        const { url, headers } = JSON.parse(json);
        const reply = answer(url, headers);
        queueMicrotask(() => (reply ? done(null, reply[0], 'application/json', JSON.stringify(reply[1])) : done('offline', 0, '', '')));
      },
    });
    vm.runInContext(script, context);
    const card = { id: 'c', kind: 'panel', connectionId: 'home', size: 'medium', dashboardUid: 'd', dashboardTitle: 'D', panelId: 1, panelTitle: 'CPU', panelType: 'stat' };
    const configuration = {
      widgets: [{ id: 'w', name: 'Lab', cards: [card] }],
      connections: [{ id: 'home', name: 'Home', url: 'http://grafana.lan', credentials: { kind: 'basic', username: 'ana', password: 'pässword' } }],
    };
    context.refreshWidgets(JSON.stringify(configuration), previous, (data: string, problem: string | null) => resolve({ data: JSON.parse(data), problem }));
  });

  const working: Answer = (url) => {
    if (url.endsWith('/api/frontend/settings')) return [200, { datasources: { Demo: { uid: 'x', name: 'Demo', type: 'prometheus' } } }];
    if (url.includes('/api/dashboards/uid/d')) return [200, { dashboard: { title: 'D', panels: [{ id: 1, type: 'stat', title: 'CPU', datasource: { uid: 'x' }, targets: [{ refId: 'A' }] }] } }];
    if (url.includes('/api/ds/query')) return [200, { results: { A: { frames: [{ schema: { fields: [{ name: 'Time', type: 'time' }, { name: 'cpu', type: 'number' }] }, data: { values: [[1, 2, 3], [4, 5, 6]] } }] } } }];
    return [404, {}];
  };

  it('reads and draws the cards', async () => {
    let authorization = '';
    const { data, problem } = await refresh((url, headers) => { authorization = headers.Authorization; return working(url, headers); });
    expect(problem).toBeNull();
    expect(authorization).toBe(`Basic ${Buffer.from('ana:pässword').toString('base64')}`);
    expect(data.first).toBe('w');
    expect(data.widgets.w.cards[0]).toMatchObject({ title: 'CPU', value: '6', spark: [4, 5, 6] });
    expect(marks(data.widgets.w.cards[0].drawing, 'value')[0].text).toBe('6');
  });

  it('keeps the old values when Grafana is out of reach', async () => {
    const before = (await refresh(working)).data;
    before.widgets.w.updated = '09:00';
    const { data, problem } = await refresh(() => null, JSON.stringify(before));
    expect(problem).toMatch(/Can't reach grafana.lan/);
    expect(data.widgets.w).toEqual(before.widgets.w);
  });

  it('explains the problem when there are no old values', async () => {
    const { data } = await refresh(() => null);
    expect(data.widgets.w.problem).toMatch(/Can't reach grafana.lan/);
  });
});
