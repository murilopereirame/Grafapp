import { requireNativeModule } from 'expo';

import type { Connection } from '@/grafana/client';
import type { WidgetDefinition } from '@/store/views';

import { type Contents, iosData, type RefreshConfiguration } from './content';
import widget from './grafana-widget';
import type { IosWidgetData } from './types';

export interface RefreshStatus {
  /** When the widget last tried to refresh by itself, in ms. */
  at: number;
  problem?: string;
}

/** Added by patches/expo-widgets. */
const native = requireNativeModule<{
  setRefreshConfiguration(configuration: string): void;
  getRefreshStatus(): RefreshStatus | null;
}>('ExpoWidgets');

/** Hands every widget's content to the one configurable iOS widget, which picks by id. */
export function publish(widgets: WidgetDefinition[], contents: Contents) {
  widget.updateSnapshot({ data: JSON.stringify(iosData(widgets, contents)) });
  widget.setConfigurationParameterEnum('widget', widgets.map(({ id, name }) => ({ name, value: id })));
}

/** What widgets show now. The widget refreshes itself too, so its own copy is the latest. */
export async function published(): Promise<Contents> {
  const [entry] = await widget.getTimeline();
  return entry?.props.data ? ((JSON.parse(entry.props.data) as IosWidgetData).widgets ?? {}) : {};
}

/** Lets the widget read Grafana without the app. Only the connections it needs are shared. */
export function shareConfiguration(widgets: WidgetDefinition[], connections: Connection[]) {
  const used = new Set(widgets.flatMap((w) => w.cards.map((c) => c.connectionId)));
  const configuration: RefreshConfiguration = { widgets, connections: connections.filter((c) => used.has(c.id)) };
  native.setRefreshConfiguration(JSON.stringify(configuration));
}

export const refreshStatus = (): RefreshStatus | null => native.getRefreshStatus();
