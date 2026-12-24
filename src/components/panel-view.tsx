import { Image } from 'expo-image';
import { Platform, View } from 'react-native';

import { BarChart, Logs, RichText, StateTimeline, Table } from '@/charts/data-panels';
import { BarGauge, Gauge, Pie, Stat } from '@/charts/summary-charts';
import { TimeSeries } from '@/charts/time-series';
import type { GrafanaClient } from '@/grafana/client';
import { timeSeries } from '@/grafana/frames';
import type { PanelData } from '@/grafana/query';
import type { Dashboard, Panel, Variables } from '@/grafana/types';
import { interpolate } from '@/grafana/variables';
import { Message, Text } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

import { AlertSummary } from './alert-summary';

interface Props {
  client: GrafanaClient;
  dashboard: Dashboard;
  panel: Panel;
  variables: Variables;
  data: PanelData | undefined;
  rendererAvailable?: boolean;
  width: number;
  height: number;
  touch?: boolean;
  detailed?: boolean;
}

/** Draws a panel with the native equivalent of its Grafana visualization. */
export function PanelView({ client, dashboard, panel, variables, data, rendererAvailable, width, height, touch, detailed }: Props) {
  const theme = useTheme();
  if (width <= 0 || height <= 0) return null;
  const size = { width, height };

  if (panel.type === 'text') {
    const content = interpolate(String(panel.options?.content ?? (panel as any).content ?? ''), { variables: { ...variables, ...panel.scopedVars }, definitions: dashboard.templating?.list });
    return <RichText content={content} mode={panel.options?.mode} {...size} />;
  }
  if (panel.type === 'alertlist') return <AlertSummary connectionId={client.connection.id} {...size} />;
  if (!data) return null;

  const { frames, from, to } = data;
  if (frames.length === 0 || frames.every((f) => f.length === 0)) {
    return data.errors.length > 0
      ? <View style={[size, { justifyContent: 'center' }]}><Text variant="label" numberOfLines={5} style={{ color: theme.danger, textAlign: 'center' }}>{data.errors[0]}</Text></View>
      : <View style={[size, { alignItems: 'center', justifyContent: 'center' }]}><Text muted>No data</Text></View>;
  }

  switch (panel.type) {
    case 'timeseries':
    case 'graph':
    case 'trend':
      if (timeSeries(frames).length === 0) return <Table frames={frames} {...size} />;
      return <TimeSeries frames={frames} panel={panel} from={from} to={to} touch={touch} detailed={detailed} {...size} />;
    case 'stat':
    case 'singlestat':
      return <Stat frames={frames} panel={panel} {...size} />;
    case 'gauge':
      return <Gauge frames={frames} panel={panel} {...size} />;
    case 'bargauge':
      return <BarGauge frames={frames} panel={panel} {...size} />;
    case 'piechart':
    case 'grafana-piechart-panel':
      return <Pie frames={frames} panel={panel} {...size} />;
    case 'barchart':
      return <BarChart frames={frames} panel={panel} {...size} />;
    case 'state-timeline':
    case 'status-history':
      return <StateTimeline frames={frames} from={from} to={to} {...size} />;
    case 'logs':
      return <Logs frames={frames} {...size} />;
    case 'table':
    case 'table-old':
      return <Table frames={frames} {...size} />;
  }

  if (rendererAvailable && Platform.OS !== 'web') {
    const query = [
      `panelId=${panel.id}`, `from=${from}`, `to=${to}`, `width=${Math.round(width * 2)}`, `height=${Math.round(height * 2)}`, 'scale=2', `theme=${theme.dark ? 'dark' : 'light'}`,
      ...Object.entries({ ...variables, ...panel.scopedVars }).flatMap(([k, values]) => values.map((v) => `var-${encodeURIComponent(k)}=${encodeURIComponent(v)}`)),
    ].join('&');
    return <Image source={{ uri: client.webUrl(`/render/d-solo/${dashboard.uid}/_?${query}`), headers: client.authHeaders() }} style={size} contentFit="contain" accessibilityLabel={panel.title} />;
  }
  return (
    <View style={size}>
      <Text variant="small" muted numberOfLines={1} style={{ height: 20 }}>{`The app can't draw “${panel.type}” panels yet, so this is the data behind it.`}</Text>
      <Table frames={frames} width={width} height={height - 20} />
    </View>
  );
}

export function PanelProblem({ error }: { error: Error }) {
  return <Message icon="warning" title="Couldn't load this panel" detail={error.message} />;
}
