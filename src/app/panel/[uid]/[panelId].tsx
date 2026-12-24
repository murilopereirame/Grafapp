import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { openLink, Table } from '@/charts/data-panels';
import { AddToSheet } from '@/components/add-to-sheet';
import { ScreenHeader } from '@/components/header-actions';
import { PanelView } from '@/components/panel-view';
import { RangePicker } from '@/components/range-picker';
import { LoadError, RequireConnection } from '@/components/screen';
import { VariableChips } from '@/components/variable-bar';
import { panelTitle } from '@/grafana/layout';
import { allPanels, STATIC_PANELS } from '@/grafana/query';
import type { Dashboard, Panel, TimeRange, Variables } from '@/grafana/types';
import { initialVariables } from '@/grafana/variables';
import { useDashboard, usePanelData } from '@/lib/queries';
import { DEFAULT_RANGE } from '@/store/cards';
import { useClient } from '@/store/connections';
import { Button, Loading, Message, Text } from '@/ui/basics';
import { isWeb, radius, useTheme } from '@/ui/theme';

const ADD = isWeb ? 'Add to a view' : 'Add to a view or widget';

type Params = { uid: string; panelId: string; connection?: string; from?: string; to?: string; vars?: string };

const parseVariables = (text?: string): Variables => {
  try {
    const value = JSON.parse(text ?? '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
};

export default function PanelScreen() {
  const params = useLocalSearchParams<Params>();
  const client = useClient(params.connection);
  const { data, error, refetch } = useDashboard(client?.connection.id, params.uid);
  const panel = data && allPanels(data).find((p) => String(p.id) === params.panelId);
  if (data && client && panel) return <PanelDetail dashboard={data} panel={panel} connectionId={client.connection.id} params={params} />;
  return (
    <RequireConnection>
      <ScreenHeader title="" />
      {error ? <LoadError error={error} connectionId={client?.connection.id} onRetry={() => void refetch()} />
        : data ? <Message icon="dashboards" title="This panel was removed from its dashboard" /> : <Loading label="Loading panel" />}
    </RequireConnection>
  );
}

function PanelDetail({ dashboard, panel, connectionId, params }: { dashboard: Dashboard; panel: Panel; connectionId: string; params: Params }) {
  const theme = useTheme();
  const client = useClient(connectionId)!;
  const window = useWindowDimensions();
  const definitions = dashboard.templating?.list ?? [];
  const [range, setRange] = useState<TimeRange>(params.from && params.to ? { from: params.from, to: params.to } : (dashboard.time ?? DEFAULT_RANGE));
  const [variables, setVariables] = useState<Variables>(() => ({ ...initialVariables(definitions), ...parseVariables(params.vars) }));
  const [width, setWidth] = useState(0);
  const [adding, setAdding] = useState(false);
  const { data, error, isLoading, refetch } = usePanelData({ connectionId, dashboard, panel, range, variables, width });

  const title = panelTitle(panel, dashboard, variables) || dashboard.title;
  const inner = Math.max(0, width - 32);
  const height = Math.round(Math.max(240, Math.min(560, window.height * 0.5)));
  const isTable = /^(table|table-old|logs)$/.test(panel.type);
  return (
    <>
      <ScreenHeader title={title} actions={[
        { icon: 'refresh', label: 'Refresh', onPress: () => void refetch() },
        { icon: 'open', label: 'Open in Grafana', onPress: () => openLink(client.webUrl(`/d/${dashboard.uid}?viewPanel=${panel.id}`)) },
        { icon: 'add', label: ADD, onPress: () => setAdding(true) },
      ]} />
      <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 40 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
          <RangePicker range={range} onChange={setRange} />
          <VariableChips connectionId={connectionId} definitions={definitions} variables={variables} range={range} onChange={setVariables} />
        </ScrollView>
        <View style={{ paddingHorizontal: 16, gap: 16 }}>
          <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ backgroundColor: theme.card, borderRadius: radius.card, padding: 16, minHeight: height, justifyContent: 'center' }}>
            {error ? <Message icon="warning" title="Couldn't load this panel" detail={error.message} action="Try again" onAction={() => void refetch()} />
              : isLoading && !STATIC_PANELS.has(panel.type) ? <Loading label="Loading panel" />
                : <PanelView client={client} dashboard={dashboard} panel={panel} variables={variables} data={data} width={inner} height={isTable ? height * 1.3 : height} touch detailed />}
          </View>
          {!!data?.errors.length && data.frames.length > 0 && <Text variant="label" style={{ color: theme.danger }}>{data.errors.join('\n')}</Text>}
          {!!data?.skippedTransformations.length && <Text variant="label" muted>{`This panel uses transformations the app doesn't support (${data.skippedTransformations.join(', ')}), so numbers may differ from Grafana.`}</Text>}
          {!!panel.description && <Text muted>{panel.description}</Text>}
          <View style={{ flexDirection: 'row' }}><Button label={ADD} icon="add" onPress={() => setAdding(true)} /></View>
          {!isTable && !!data?.frames.length && (
            <View style={{ backgroundColor: theme.card, borderRadius: radius.card, padding: 16, gap: 8 }}>
              <Text variant="heading">Data</Text>
              <Table frames={data.frames} width={inner} height={320} />
            </View>
          )}
        </View>
      </ScrollView>
      {adding && <AddToSheet onClose={() => setAdding(false)} card={{
        connectionId, dashboardUid: dashboard.uid, dashboardTitle: dashboard.title, panelId: panel.id, panelTitle: title, panelType: panel.type,
        range, variables,
      }} />}
    </>
  );
}
