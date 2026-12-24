// Seeds a throwaway Grafana with a TestData source and a demo dashboard, and prints a
// Viewer service account token. Usage: node scripts/seed-grafana.mjs http://localhost:3000 admin admin
import { Buffer } from 'node:buffer';

const [base = 'http://localhost:3000', user = 'admin', pass = 'admin'] = process.argv.slice(2);
const headers = {
  'Content-Type': 'application/json',
  Authorization: 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64'),
};
async function api(method, path, body, allow = []) {
  const res = await fetch(base + path, { method, headers, body: body && JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok && !allow.includes(res.status)) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json;
}

const ds = { type: 'grafana-testdata-datasource', uid: 'demo-testdata' };
await api('POST', '/api/datasources', { name: 'Demo TestData', type: ds.type, uid: ds.uid, access: 'proxy', isDefault: true }, [409]);
await api('POST', '/api/folders', { uid: 'demo', title: 'Homelab' }, [409, 412]);

let id = 0;
const walk = (refId, alias, start, spread, extra = {}) => ({ refId, datasource: ds, scenarioId: 'random_walk', alias, startValue: start, spread, min: 0, ...extra });
const csv = (refId, csvContent) => ({ refId, datasource: ds, scenarioId: 'csv_content', csvContent });
const steps = (...s) => ({ mode: 'absolute', steps: s.map(([color, value]) => ({ color, value: value ?? null })) });
const panel = (type, title, gridPos, targets, defaults = {}, options = {}, rest = {}) => ({
  id: ++id, type, title, gridPos, targets, datasource: ds,
  fieldConfig: { defaults: { color: { mode: 'palette-classic' }, ...defaults }, overrides: [] }, options, ...rest,
});
const thr = (...s) => ({ thresholds: steps(...s), color: { mode: 'thresholds' } });

const panels = [
  panel('stat', 'CPU', { x: 0, y: 0, w: 6, h: 5 }, [walk('A', 'cpu', 40, 6, { max: 100 })], { unit: 'percent', decimals: 1, ...thr(['green'], ['orange', 60], ['red', 85]) }, { reduceOptions: { calcs: ['lastNotNull'] }, graphMode: 'area', colorMode: 'value' }),
  panel('gauge', 'Memory', { x: 6, y: 0, w: 6, h: 5 }, [walk('A', 'mem', 11e9, 4e8, { max: 16e9 })], { unit: 'bytes', min: 0, max: 17179869184, ...thr(['green'], ['orange', 1e10], ['red', 15e9]) }, { reduceOptions: { calcs: ['lastNotNull'] } }),
  panel('stat', 'Service', { x: 12, y: 0, w: 6, h: 5 }, [csv('A', 'up\n1')], { mappings: [{ type: 'value', options: { 0: { text: 'Down', color: 'red' }, 1: { text: 'Up', color: 'green' } } }], ...thr(['red'], ['green', 1]) }, { reduceOptions: { calcs: ['lastNotNull'] }, colorMode: 'background', graphMode: 'none' }),
  panel('piechart', 'Disk usage', { x: 18, y: 0, w: 6, h: 5 }, [csv('A', 'Media,Backups,System,Photos\n5200000000000,1800000000000,240000000000,910000000000')], { unit: 'decbytes' }, { reduceOptions: { calcs: ['lastNotNull'] }, pieType: 'donut' }),
  panel('timeseries', 'Network traffic on $host', { x: 0, y: 5, w: 12, h: 8 }, [walk('A', 'Received', 4e6, 8e5), walk('B', 'Sent', 2e6, 4e5)], { unit: 'Bps', custom: { fillOpacity: 12, lineWidth: 2 } }, { legend: { showLegend: true, calcs: ['mean', 'max'] } }),
  panel('timeseries', 'Request latency', { x: 12, y: 5, w: 12, h: 8 }, [walk('A', 'p50', 120, 12), walk('B', 'p90', 260, 20), walk('C', 'p99', 480, 40)], { unit: 'ms', custom: { thresholdsStyle: { mode: 'line' } }, thresholds: steps(['green'], ['red', 500]) }),
  panel('bargauge', 'Temperatures', { x: 0, y: 13, w: 8, h: 7 }, [csv('A', 'CPU,GPU,NVMe,Chassis\n61,74,48,33')], { unit: 'celsius', min: 0, max: 100, ...thr(['green'], ['orange', 60], ['red', 80]) }, { orientation: 'horizontal', displayMode: 'gradient', reduceOptions: { calcs: ['lastNotNull'] } }),
  panel('table', 'Containers', { x: 8, y: 13, w: 16, h: 7 }, [csv('A', 'name,cpu,memory,restarts\ngrafana,2.4,182000000,0\nprometheus,8.1,1240000000,1\nqbittorrent,14.7,640000000,0\npostgres,5.2,512000000,3\nnginx,0.3,22000000,0')], {}, {}, {
    transformations: [{ id: 'organize', options: { excludeByName: { restarts: true }, renameByName: { name: 'Container', cpu: 'CPU', memory: 'Memory' }, indexByName: {} } }],
  }),
  panel('state-timeline', 'Uptime', { x: 0, y: 20, w: 12, h: 6 }, [
    { refId: 'A', datasource: ds, scenarioId: 'predictable_pulse', alias: 'router', pulseWave: { timeStep: 60, onCount: 50, offCount: 4, onValue: 1, offValue: 0 } },
    { refId: 'B', datasource: ds, scenarioId: 'predictable_pulse', alias: 'nas', pulseWave: { timeStep: 60, onCount: 120, offCount: 10, onValue: 1, offValue: 0 } },
  ], { mappings: [{ type: 'value', options: { 0: { text: 'Down', color: 'red' }, 1: { text: 'Up', color: 'green' } } }] }),
  panel('barchart', 'Downloads by day', { x: 12, y: 20, w: 12, h: 6 }, [csv('A', 'day,TV,Films\nMon,12,4\nTue,9,2\nWed,14,6\nThu,7,1\nFri,18,8\nSat,25,12\nSun,21,9')]),
  panel('text', 'Notes', { x: 0, y: 26, w: 8, h: 6 }, [], {}, { mode: 'markdown', content: '## Runbook\n\nRestart the stack with **compose**.\n\n- Check the *NAS* first\n- See [the docs](https://grafana.com/docs)' }),
  panel('logs', 'System logs', { x: 8, y: 26, w: 16, h: 6 }, [{ refId: 'A', datasource: ds, scenarioId: 'logs', lines: 20 }]),
  panel('heatmap', 'Unsupported heatmap', { x: 0, y: 32, w: 12, h: 6 }, [walk('A', 'x', 10, 2)]),
  panel('timeseries', 'Broken query', { x: 12, y: 32, w: 12, h: 6 }, [{ refId: 'A', datasource: ds, scenarioId: 'server_error_500' }]),
  { id: ++id, type: 'row', title: 'Per host: $host', collapsed: false, gridPos: { x: 0, y: 38, w: 24, h: 1 }, panels: [] },
];
const load = panel('stat', 'Load $host', { x: 0, y: 39, w: 8, h: 4 }, [walk('A', '$host', 2, 0.4)], { decimals: 2 }, { reduceOptions: { calcs: ['mean'] } });
panels.push({ ...load, repeat: 'host', repeatDirection: 'h', maxPerRow: 3 });

await api('POST', '/api/dashboards/db', {
  folderUid: 'demo', overwrite: true,
  dashboard: {
    uid: 'homelab', title: 'Homelab overview', tags: ['homelab', 'demo'], timezone: 'browser', schemaVersion: 41, time: { from: 'now-3h', to: 'now' }, refresh: '30s',
    templating: { list: [{ type: 'custom', name: 'host', label: 'Host', multi: true, includeAll: true, query: 'nas,router,media', current: { text: ['nas', 'router'], value: ['nas', 'router'] }, options: ['nas', 'router', 'media'].map((v) => ({ text: v, value: v, selected: v !== 'media' })) }] },
    panels,
  },
});
id = 0;
await api('POST', '/api/dashboards/db', {
  overwrite: true,
  dashboard: { uid: 'power', title: 'Power and solar', tags: ['energy'], schemaVersion: 41, time: { from: 'now-24h', to: 'now' },
    panels: [panel('timeseries', 'Consumption', { x: 0, y: 0, w: 24, h: 8 }, [walk('A', 'House', 850, 90)], { unit: 'watt', custom: { fillOpacity: 20 } })] },
});

const name = 'grafapp-demo-' + Date.now();
const sa = await api('POST', '/api/serviceaccounts', { name, role: 'Viewer' });
const token = await api('POST', `/api/serviceaccounts/${sa.id}/tokens`, { name });
console.log(token.key);
