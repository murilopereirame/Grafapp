import { Pressable } from 'react-native';
import { router } from 'expo-router';

import { panelTitle } from '@/grafana/layout';
import type { Dashboard, Panel, TimeRange, Variables } from '@/grafana/types';
import { usePanelData } from '@/lib/queries';
import { clientFor } from '@/store/connections';
import { Text } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

import { PanelView } from './panel-view';
import { Tile, tileContent } from './tile';

/** Panels whose own content scrolls or has links, so a tap on them isn't always "open". */
const SELF_SCROLLING = /^(table|table-old|logs|text|bargauge)$/;

export const panelHref = (connectionId: string, dashboardUid: string, panel: Panel, range: TimeRange, variables: Variables) => ({
  pathname: '/panel/[uid]/[panelId]' as const,
  params: { uid: dashboardUid, panelId: String(panel.id), connection: connectionId, from: range.from, to: range.to, vars: JSON.stringify({ ...variables, ...panel.scopedVars }) },
});

export function PanelTile({ connectionId, dashboard, panel, range, variables, title, width, height, visible, toolbar }: {
  connectionId: string; dashboard: Dashboard; panel: Panel; range: TimeRange; variables: Variables; title?: string; width: number; height: number; visible: boolean; toolbar?: React.ReactNode;
}) {
  const theme = useTheme();
  const client = clientFor(connectionId);
  const content = tileContent(width, height);
  const query = usePanelData({ connectionId, dashboard, panel, range, variables, width: content.width, enabled: visible });
  if (!client) return null;
  const open = toolbar ? undefined : () => router.push(panelHref(connectionId, dashboard.uid, panel, range, variables));

  const body = query.error
    ? <Text variant="label" numberOfLines={6} style={{ color: theme.danger }}>{query.error.message}</Text>
    : <PanelView client={client} dashboard={dashboard} panel={panel} variables={variables} data={query.data} {...content} />;
  const warnings = query.data?.errors.length && query.data.frames.length > 0 ? query.data.errors[0] : undefined;
  return (
    <Tile title={title ?? panelTitle(panel, dashboard, variables)} width={width} height={height} busy={visible && query.isLoading} warning={warnings} onPress={open} toolbar={toolbar}>
      {open && !SELF_SCROLLING.test(panel.type) ? <Pressable onPress={open} accessible={false} style={content}>{body}</Pressable> : body}
    </Tile>
  );
}
