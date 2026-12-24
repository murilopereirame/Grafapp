import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Sparkline } from '@/charts/summary-charts';
import { reducerLabel } from '@/grafana/reduce';
import { useDashboard, usePanelData } from '@/lib/queries';
import { pickValue, resolveCard } from '@/store/cards';
import { useConnections } from '@/store/connections';
import type { Card, PanelCard, ValueCard } from '@/store/views';
import { Text } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

import { AlertSummary } from './alert-summary';
import { panelHref, PanelTile } from './panel-tile';
import { Tile, tileContent } from './tile';

interface Props<T> {
  card: T;
  width: number;
  height: number;
  visible: boolean;
  toolbar?: ReactNode;
}

export function CardTile({ card, ...rest }: Props<Card>) {
  const connection = useConnections((s) => s.connections.find((c) => c.id === card.connectionId));
  if (!connection) return <Tile title={card.title ?? 'Card'} {...rest}><Text muted>Its Grafana connection was removed.</Text></Tile>;
  if (card.kind === 'alerts') {
    return (
      <Tile title={card.title || `Alerts on ${connection.name}`} width={rest.width} height={rest.height} toolbar={rest.toolbar}
        onPress={rest.toolbar ? undefined : () => { useConnections.getState().setActive(card.connectionId); router.navigate('/alerts'); }}>
        <AlertSummary connectionId={card.connectionId} {...tileContent(rest.width, rest.height)} />
      </Tile>
    );
  }
  return <SourcedCard card={card} {...rest} />;
}

function SourcedCard({ card, width, height, visible, toolbar }: Props<PanelCard | ValueCard>) {
  const theme = useTheme();
  const { data: dashboard, error } = useDashboard(card.connectionId, visible ? card.dashboardUid : undefined);
  const title = card.title || card.panelTitle || card.dashboardTitle;
  if (error || !dashboard) {
    return <Tile title={title} width={width} height={height} busy={visible && !error} toolbar={toolbar}>{error && <Text variant="label" numberOfLines={4} style={{ color: theme.danger }}>{error.message}</Text>}</Tile>;
  }
  let resolved;
  try {
    resolved = resolveCard(card, dashboard);
  } catch (problem) {
    return <Tile title={title} width={width} height={height} toolbar={toolbar}><Text variant="label" style={{ color: theme.danger }}>{(problem as Error).message}</Text></Tile>;
  }
  if (card.kind === 'value') return <ValueTile card={card} resolved={resolved} width={width} height={height} visible={visible} toolbar={toolbar} />;
  return <PanelTile connectionId={card.connectionId} {...resolved} width={width} height={height} visible={visible} toolbar={toolbar} />;
}

function ValueTile({ card, resolved, width, height, visible, toolbar }: Props<ValueCard> & { resolved: ReturnType<typeof resolveCard> }) {
  const theme = useTheme();
  const content = tileContent(width, height);
  const { dashboard, panel, range, variables, title } = resolved;
  const query = usePanelData({ connectionId: card.connectionId, dashboard, panel, range, variables, width: content.width, enabled: visible });
  const item = query.data && pickValue(card, query.data, panel);
  const problem = query.error?.message ?? (query.data?.frames.length === 0 ? query.data.errors[0] : undefined);
  const open = toolbar ? undefined : () => router.push(panelHref(card.connectionId, dashboard.uid, panel, range, variables));
  const size = item ? Math.max(16, Math.min(40, (content.width / Math.max(item.value.length, 1)) * 1.7)) : 30;
  const sparkHeight = Math.max(0, Math.min(90, content.height - size * 1.2 - 24));
  return (
    <Tile title={title} width={width} height={height} busy={visible && query.isLoading} onPress={open} toolbar={toolbar}>
      <Pressable onPress={open} disabled={!open} accessible={false} style={{ flex: 1 }}>
        {problem ? <Text variant="label" numberOfLines={4} style={{ color: theme.danger }}>{problem}</Text> : query.data && (
          <>
            <Text numberOfLines={1} style={{ fontSize: size, lineHeight: size * 1.2, fontWeight: '700' }}>{item?.value ?? 'No data'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {item && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: item.color }} />}
              <Text variant="small" muted numberOfLines={1} style={{ flex: 1 }}>{[reducerLabel(card.reducer), card.series].filter(Boolean).join(' of ')}</Text>
            </View>
            {item && item.spark.length > 1 && <View style={{ marginTop: 'auto' }}><Sparkline values={item.spark} color={item.color} width={content.width} height={sparkHeight} /></View>}
          </>
        )}
      </Pressable>
    </Tile>
  );
}
