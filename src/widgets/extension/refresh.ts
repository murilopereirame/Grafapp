import { GrafanaClient } from '@/grafana/client';

import { iosData, readContents, type RefreshConfiguration } from '../content';
import type { IosWidgetData } from '../types';

// scripts/build-widget-refresh.mjs bundles this for the iOS widget extension, where the widget reads
// Grafana by itself. It runs in plain JavaScriptCore: no React Native, no timers, no fetch.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function btoa(binary: string): string {
  let out = '';
  for (let i = 0; i < binary.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => binary.charCodeAt(i + k));
    const bits = (a << 16) | ((b || 0) << 8) | (c || 0);
    out += ALPHABET[bits >> 18] + ALPHABET[(bits >> 12) & 63] + (Number.isNaN(b) ? '=' : ALPHABET[(bits >> 6) & 63]) + (Number.isNaN(c) ? '=' : ALPHABET[bits & 63]);
  }
  return out;
}

Object.assign(globalThis, {
  btoa,
  /** Calls `done` with the widget's new data, or with nothing when it can't be worked out, and with the first problem. */
  refreshWidgets(configuration: string, previous: string, done: (data: string | null, problem: string | null) => void) {
    (async () => {
      const { widgets, connections } = JSON.parse(configuration) as RefreshConfiguration;
      let before: Partial<IosWidgetData> = {};
      try {
        before = JSON.parse(previous);
      } catch {
        // Nothing was saved yet.
      }
      const clients = new Map(connections.map((c) => [c.id, new GrafanaClient(c)]));
      const { contents, problem } = await readContents(widgets, (id) => clients.get(id) ?? null, before.widgets ?? {});
      done(JSON.stringify(iosData(widgets, contents)), problem ?? null);
    })().catch((error) => done(null, String(error?.message ?? error)));
  },
});
