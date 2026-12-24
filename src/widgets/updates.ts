import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';

import { downsample } from '@/grafana/summary';
import { type WidgetRow, widgetRows } from '@/store/cards';
import { clientFor, useConnections } from '@/store/connections';
import { type Card, useViews, viewsLoaded, type WidgetDefinition } from '@/store/views';

import { publish } from './publish';
import type { WidgetContent } from './types';

const TASK = 'grafapp.widgets';
const CACHE = 'grafapp.widget-contents';
const MAX_ROWS = 8;

function linkTo(cards: Card[]): string {
  const [card] = cards;
  if (cards.length !== 1) return 'grafapp:///';
  if (card.kind === 'alerts') return 'grafapp:///alerts';
  return `grafapp:///panel/${encodeURIComponent(card.dashboardUid)}/${card.panelId}?connection=${encodeURIComponent(card.connectionId)}`;
}

async function contentOf(widget: WidgetDefinition, previous?: WidgetContent): Promise<WidgetContent> {
  const base = { name: widget.name, url: linkTo(widget.cards), updated: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
  const results = await Promise.allSettled(widget.cards.map((card) => {
    const client = clientFor(card.connectionId);
    return client ? widgetRows(card, client, MAX_ROWS) : Promise.reject(new Error('Its connection was removed'));
  }));
  if (results.length > 0 && results.every((r) => r.status === 'rejected')) {
    // Old values with their old time are more useful than an error.
    if (previous && previous.rows.length > 0) return { ...previous, name: base.name, url: base.url };
    return { ...base, rows: [], problem: (results[0].reason as Error).message };
  }
  const rows = results.flatMap((r, i): WidgetRow[] => {
    if (r.status === 'fulfilled') return r.value;
    const card = widget.cards[i];
    return [{ title: card.title || ('panelTitle' in card ? card.panelTitle : 'Alerts'), value: 'Unavailable', color: '#8E8E8E', spark: [] }];
  });
  return { ...base, rows: rows.slice(0, MAX_ROWS).map((r) => ({ ...r, spark: downsample(r.spark, 32) })) };
}

async function update() {
  await Promise.all([useConnections.getState().load(), viewsLoaded()]);
  const { widgets } = useViews.getState();
  const cached: Record<string, WidgetContent> = JSON.parse((await AsyncStorage.getItem(CACHE).catch(() => null)) ?? '{}');
  const contents = await Promise.all(widgets.map(async (w) => ({ id: w.id, content: await contentOf(w, cached[w.id]) })));
  publish(contents);
  await AsyncStorage.setItem(CACHE, JSON.stringify(Object.fromEntries(contents.map((c) => [c.id, c.content]))));
}

let running: Promise<void> | null = null;
let again = false;

/** Reads fresh values and redraws the widgets. Calls made during an update lead to one more at the end. */
export function syncWidgets(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await update();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

// Defined when the app's code loads, because the system can start the app just to run this.
TaskManager.defineTask(TASK, async () => {
  try {
    await syncWidgets();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

const report = (error: unknown) => console.warn('Widgets were not updated', error);

/** Keeps widgets current while the app is open, and asks the system for background updates. */
export function startWidgetUpdates() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => syncWidgets().catch(report), 1000);
  };
  soon();
  useViews.subscribe((state, before) => { if (state.widgets !== before.widgets) soon(); });
  useConnections.subscribe((state, before) => { if (state.connections !== before.connections) soon(); });
  AppState.addEventListener('change', (state) => { if (state === 'active') soon(); });
  BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(report);
}
