import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Connection } from '@/grafana/client';
import type { WidgetDefinition } from '@/store/views';

import type { Contents } from './content';
import { slots } from './slot-widgets';

const CACHE = 'grafapp.widget-contents';

/** Android widgets can't be configured one by one, so the nth widget shows the nth definition. */
export function publish(widgets: WidgetDefinition[], contents: Contents) {
  slots.forEach((slot, i) => slot.updateSnapshot({ data: widgets[i] ? JSON.stringify(contents[widgets[i].id]) : '' }));
  void AsyncStorage.setItem(CACHE, JSON.stringify(contents)).catch(() => {});
}

export const published = async (): Promise<Contents> => JSON.parse((await AsyncStorage.getItem(CACHE)) ?? '{}');

/** Android runs the app's own code to refresh widgets, so there's nothing to share. */
export function shareConfiguration(_widgets: WidgetDefinition[], _connections: Connection[]) {}

export const refreshStatus = (): { at: number; problem?: string } | null => null;
