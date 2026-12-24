import type { GrafanaClient } from '@/grafana/client';
import { allPanels, type PanelData, runPanel } from '@/grafana/query';
import { countAlerts, describeAlerts, type SummaryItem, summarize } from '@/grafana/summary';
import type { Dashboard, Panel, TimeRange, Variables } from '@/grafana/types';
import { initialVariables } from '@/grafana/variables';
import { panelTitle } from '@/grafana/layout';

import type { Card, PanelCard, ValueCard } from './views';

export const DEFAULT_RANGE: TimeRange = { from: 'now-6h', to: 'now' };

export interface ResolvedCard {
  dashboard: Dashboard;
  panel: Panel;
  range: TimeRange;
  variables: Variables;
  title: string;
}

/** Combines a saved card with the current version of its dashboard. */
export function resolveCard(card: PanelCard | ValueCard, dashboard: Dashboard): ResolvedCard {
  const panel = allPanels(dashboard).find((p) => p.id === card.panelId);
  if (!panel) throw new Error('This panel was removed from its dashboard.');
  const variables = { ...initialVariables(dashboard.templating?.list), ...card.variables };
  return { dashboard, panel, variables, range: card.range ?? dashboard.time ?? DEFAULT_RANGE, title: card.title || panelTitle(panel, dashboard, variables) || dashboard.title };
}

export function pickValue(card: ValueCard, data: PanelData, panel: Panel): SummaryItem | undefined {
  const items = summarize(data.frames, panel, card.reducer);
  return (card.series && items.find((i) => i.title === card.series)) || items[0];
}

export interface WidgetRow {
  title: string;
  value: string;
  color: string;
  spark: number[];
}

/** What a card looks like in a home screen widget: a few labelled values. */
export async function widgetRows(card: Card, client: GrafanaClient, limit: number): Promise<WidgetRow[]> {
  if (card.kind === 'alerts') {
    const summary = describeAlerts(countAlerts(await client.alertRules()));
    return [{ title: card.title || 'Alerts', value: summary.value, color: summary.color, spark: [] }];
  }
  const resolved = resolveCard(card, await client.dashboard(card.dashboardUid));
  const data = await runPanel({ client, ...resolved, maxDataPoints: 60 });
  if (data.frames.length === 0 && data.errors.length > 0) throw new Error(data.errors[0]);
  const row = (item: SummaryItem, title: string): WidgetRow => ({ title, value: item.value, color: item.color, spark: item.spark });
  if (card.kind === 'value') {
    const item = pickValue(card, data, resolved.panel);
    return item ? [row(item, resolved.title)] : [{ title: resolved.title, value: 'No data', color: '#8E8E8E', spark: [] }];
  }
  const items = summarize(data.frames, resolved.panel).slice(0, limit);
  if (items.length === 0) return [{ title: resolved.title, value: 'No data', color: '#8E8E8E', spark: [] }];
  return items.length === 1 ? [row(items[0], resolved.title)] : items.map((i) => row(i, i.title));
}
