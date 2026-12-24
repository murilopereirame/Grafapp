import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { AppState } from 'react-native';

import { clientFor, useConnections } from '@/store/connections';
import { useViews, viewsLoaded } from '@/store/views';

import { type Contents, readContents } from './content';
import { publish, published, shareConfiguration } from './publish';

export { refreshStatus } from './publish';

const TASK = 'grafapp.widgets';

async function update() {
  await Promise.all([useConnections.getState().load(), viewsLoaded()]);
  const { widgets } = useViews.getState();
  // Shared first, so that the widget can refresh itself even if this update is cut short.
  shareConfiguration(widgets, useConnections.getState().connections);
  const before = await published().catch((): Contents => ({}));
  const { contents } = await readContents(widgets, clientFor, before);
  publish(widgets, contents);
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

/**
 * Keeps widgets current while the app is open, and asks the system for background updates.
 * Those are rare on iOS, where the widget also refreshes itself. See extension/refresh.ts.
 */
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
