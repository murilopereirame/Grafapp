import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { openLink } from '@/charts/data-panels';
import { Canvas } from '@/components/canvas';
import { ScreenHeader } from '@/components/header-actions';
import { PanelTile } from '@/components/panel-tile';
import { RangePicker } from '@/components/range-picker';
import { LoadError, RequireConnection } from '@/components/screen';
import { VariableChips } from '@/components/variable-bar';
import { flattenPanels, layoutPanels, panelTitle } from '@/grafana/layout';
import type { Dashboard, TimeRange, Variables } from '@/grafana/types';
import { initialVariables } from '@/grafana/variables';
import { queryClient, useDashboard } from '@/lib/queries';
import { DEFAULT_RANGE } from '@/store/cards';
import { useClient } from '@/store/connections';
import { Loading, Message, Text } from '@/ui/basics';
import { Icon } from '@/ui/icon';

export default function DashboardScreen() {
  const { uid, connection } = useLocalSearchParams<{ uid: string; connection?: string }>();
  const client = useClient(connection);
  const { data, error, refetch } = useDashboard(client?.connection.id, uid);
  return (
    <RequireConnection>
      {data && client ? <DashboardView key={uid} dashboard={data} connectionId={client.connection.id} /> : (
        <>
          <ScreenHeader title="" />
          {error ? <LoadError error={error} connectionId={client?.connection.id} onRetry={() => void refetch()} /> : <Loading label="Loading dashboard" />}
        </>
      )}
    </RequireConnection>
  );
}

function DashboardView({ dashboard, connectionId }: { dashboard: Dashboard; connectionId: string }) {
  const client = useClient(connectionId)!;
  const definitions = dashboard.templating?.list ?? [];
  const [range, setRange] = useState<TimeRange>(dashboard.time ?? DEFAULT_RANGE);
  const [variables, setVariables] = useState<Variables>(() => initialVariables(definitions));
  const [toggled, setToggled] = useState<ReadonlySet<number>>(new Set());
  const [refreshing, setRefreshing] = useState(false);
  const panels = flattenPanels(dashboard, variables, toggled);

  const refresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[1] === connectionId && (queryKey[0] === 'panel' || queryKey[0] === 'dashboard') });
    setRefreshing(false);
  };
  const toggleRow = (id: number) => setToggled((s) => {
    const next = new Set(s);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  return (
    <>
      <ScreenHeader title={dashboard.title} actions={[
        { icon: 'refresh', label: 'Refresh', onPress: () => void refresh() },
        { icon: 'open', label: 'Open in Grafana', onPress: () => openLink(client.webUrl(`/d/${dashboard.uid}`)) },
      ]} />
      <Canvas
        layout={(width) => layoutPanels(panels, width)}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        header={(inset) => (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.filters, { paddingHorizontal: inset }]}>
            <RangePicker range={range} onChange={setRange} />
            <VariableChips connectionId={connectionId} definitions={definitions} variables={variables} range={range} onChange={setVariables} />
          </ScrollView>
        )}
        render={({ item, width, height }, visible) => item.type === 'row' ? (
          <Pressable onPress={() => toggleRow(item.id)} accessibilityRole="button" accessibilityState={{ expanded: !item.collapsed }} style={[styles.row, { height }]}>
            <Icon name={item.collapsed ? 'forward' : 'down'} size={18} />
            <Text variant="heading" numberOfLines={1}>{panelTitle(item, dashboard, variables)}</Text>
          </Pressable>
        ) : <PanelTile connectionId={connectionId} dashboard={dashboard} panel={item} range={range} variables={variables} width={width} height={height} visible={visible} />}
        footer={panels.length === 0 && <Message icon="dashboards" title="This dashboard has no panels" />}
      />
    </>
  );
}

const styles = StyleSheet.create({
  filters: { gap: 8, paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
