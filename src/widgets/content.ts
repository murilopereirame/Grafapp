import type { Connection, GrafanaClient } from '@/grafana/client';
import { runPanel } from '@/grafana/query';
import { reducerLabel } from '@/grafana/reduce';
import { countAlerts, describeAlerts, downsample, summarize } from '@/grafana/summary';
import { formatClock } from '@/grafana/time';
import type { Dashboard } from '@/grafana/types';
import { interpolate } from '@/grafana/variables';
import { pickValue, resolveCard } from '@/store/cards';
import type { Card, WidgetDefinition } from '@/store/views';

import { type Drawing, drawAlerts, drawPanel, drawText, drawValue } from './drawing';
import type { IosWidgetData, WidgetCard, WidgetContent } from './types';

// This runs in the app and, without it, in the iOS widget extension. It can't use React Native.

/** All that's needed to refresh widgets. It holds credentials, so it's only ever stored in the Keychain. */
export interface RefreshConfiguration {
  widgets: WidgetDefinition[];
  connections: Connection[];
}

export type Contents = Record<string, WidgetContent>;

const GRAY = '#8E8E8E';

const linkTo = (card: Card) => (card.kind === 'alerts'
  ? 'grafapp:///alerts'
  : `grafapp:///panel/${encodeURIComponent(card.dashboardUid)}/${card.panelId}?connection=${encodeURIComponent(card.connectionId)}`);

const titleOf = (card: Card) => card.title || (card.kind === 'alerts' ? 'Alerts' : card.panelTitle);

/** A few words in place of a chart, broken into lines that fit a small card. */
function note(text: string): Drawing {
  const lines = text.match(/\S.{0,25}(?=\s|$)|\S{1,26}/g) ?? [text];
  return { inset: [0, 0, 0, 0], marks: [{ op: 'list', row: 14, items: lines.slice(0, 8).map((line) => ({ text: line })) }] };
}

/** Reads a card's data and draws it. */
export async function widgetCard(card: Card, client: GrafanaClient, dashboardOf = (uid: string) => client.dashboard(uid)): Promise<WidgetCard> {
  const base = { url: linkTo(card), spark: [] };
  if (card.kind === 'alerts') {
    const rules = await client.alertRules();
    const { value, color, detail } = describeAlerts(countAlerts(rules));
    const urgent = rules.filter((r) => r.state === 'firing' || r.state === 'pending').map((r) => ({ name: r.name, firing: r.state === 'firing' }));
    return { ...base, title: titleOf(card), value, color, drawing: drawAlerts(value, color, detail, urgent) };
  }

  const resolved = resolveCard(card, await dashboardOf(card.dashboardUid));
  const { panel, title, dashboard, variables } = resolved;
  if (panel.type === 'text') {
    const content = interpolate(String(panel.options?.content ?? ''), { variables: { ...variables, ...panel.scopedVars }, definitions: dashboard.templating?.list });
    return { ...base, title, value: title, color: GRAY, drawing: drawText(content, panel.options?.mode) };
  }
  const data = await runPanel({ client, ...resolved, maxDataPoints: 90 });
  if (data.frames.length === 0 && data.errors.length > 0) throw new Error(data.errors[0]);
  const item = card.kind === 'value' ? pickValue(card, data, panel) : summarize(data.frames, panel)[0];
  if (!item) return { ...base, title, value: 'No data', color: GRAY, drawing: card.kind === 'value' ? note('No data') : drawPanel(panel, data) };
  return {
    ...base, title, value: item.value, color: item.color, spark: downsample(item.spark, 32),
    drawing: card.kind === 'value' ? drawValue(item, undefined, [reducerLabel(card.reducer), card.series].filter(Boolean).join(' of ')) : drawPanel(panel, data),
  };
}

/** Reads fresh values for every widget. A widget that can't be read keeps what it showed before. */
export async function readContents(widgets: WidgetDefinition[], clientFor: (id: string) => GrafanaClient | null, previous: Contents): Promise<{ contents: Contents; problem?: string }> {
  // Cards often share a dashboard, which only has to be read once.
  const dashboards = new Map<string, Promise<Dashboard>>();
  const read = async (card: Card) => {
    const client = clientFor(card.connectionId);
    if (!client) throw new Error('Its connection was removed');
    return widgetCard(card, client, (uid) => {
      const key = `${card.connectionId} ${uid}`;
      const known = dashboards.get(key) ?? client.dashboard(uid);
      dashboards.set(key, known);
      return known;
    });
  };

  let problem: string | undefined;
  const contents: Contents = {};
  await Promise.all(widgets.map(async ({ id, name, cards }) => {
    const results = await Promise.allSettled(cards.map(read));
    const updated = formatClock(Date.now());
    const errors = results.flatMap((r) => (r.status === 'rejected' ? [(r.reason as Error).message] : []));
    problem ??= errors[0];
    if (errors.length > 0 && errors.length === results.length) {
      // Old values with their old time are more useful than an error.
      contents[id] = previous[id]?.cards?.length ? { ...previous[id], name } : { name, updated, cards: [], problem: errors[0] };
      return;
    }
    contents[id] = {
      name, updated,
      cards: results.map((r, i): WidgetCard => (r.status === 'fulfilled'
        ? r.value
        : { title: titleOf(cards[i]), value: 'Unavailable', color: GRAY, spark: [], url: linkTo(cards[i]), drawing: note((r.reason as Error).message) })),
    };
  }));
  return { contents, problem };
}

/** What the iOS widget is given: every widget's content, since one widget kind shows them all. */
export const iosData = (widgets: WidgetDefinition[], contents: Contents): IosWidgetData => ({ first: widgets[0]?.id, widgets: contents });
