import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { useTheme } from './theme';

type Names = Exclude<SymbolViewProps['name'], string>;

export const symbols = {
  home: { ios: 'house', android: 'home', web: 'home' },
  dashboards: { ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' },
  views: { ios: 'rectangle.3.group', android: 'view_quilt', web: 'view_quilt' },
  alerts: { ios: 'bell', android: 'notifications', web: 'notifications' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  done: { ios: 'checkmark', android: 'check', web: 'check' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  forward: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  down: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  clock: { ios: 'clock', android: 'schedule', web: 'schedule' },
  star: { ios: 'star.fill', android: 'star', web: 'star' },
  folder: { ios: 'folder', android: 'folder', web: 'folder' },
  open: { ios: 'arrow.up.right.square', android: 'open_in_new', web: 'open_in_new' },
  earlier: { ios: 'arrow.left', android: 'arrow_back', web: 'arrow_back' },
  later: { ios: 'arrow.right', android: 'arrow_forward', web: 'arrow_forward' },
  remove: { ios: 'trash', android: 'delete', web: 'delete' },
  size: { ios: 'arrow.up.left.and.arrow.down.right', android: 'open_in_full', web: 'open_in_full' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
  offline: { ios: 'wifi.slash', android: 'wifi_off', web: 'wifi_off' },
  widget: { ios: 'widget.small', android: 'widgets', web: 'widgets' },
  server: { ios: 'server.rack', android: 'dns', web: 'dns' },
  cloud: { ios: 'cloud', android: 'cloud', web: 'cloud' },
} satisfies Record<string, Names>;

export type IconName = keyof typeof symbols;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: ColorValue }) {
  const theme = useTheme();
  return <SymbolView name={symbols[name]} size={size} tintColor={color ?? theme.text} style={{ width: size, height: size }} />;
}
