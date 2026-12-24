import { StyleSheet, View } from 'react-native';

import { countAlerts, describeAlerts } from '@/grafana/summary';
import { useAlertRules } from '@/lib/queries';
import { Text } from '@/ui/basics';
import { Icon } from '@/ui/icon';
import { useTheme } from '@/ui/theme';

export function AlertSummary({ connectionId, width, height }: { connectionId: string; width: number; height: number }) {
  const theme = useTheme();
  const { data, error } = useAlertRules(connectionId);
  if (error) return <Text variant="label" style={{ color: theme.danger }}>{error.message}</Text>;
  if (!data) return null;
  const counts = countAlerts(data);
  const summary = describeAlerts(counts);
  const urgent = data.filter((r) => r.state === 'firing' || r.state === 'pending').slice(0, Math.max(0, Math.floor((height - 66) / 24)));
  return (
    <View style={{ width, height, justifyContent: 'center', gap: 4 }}>
      <View style={styles.row}>
        <Icon name={counts.firing + counts.pending + counts.problems > 0 ? 'warning' : counts.total ? 'done' : 'alerts'} size={24} color={summary.color} />
        <Text numberOfLines={1} style={{ fontSize: 22, fontWeight: '700', flexShrink: 1 }}>{summary.value}</Text>
      </View>
      <Text variant="label" muted numberOfLines={2}>{summary.detail}</Text>
      {urgent.map((r) => (
        <View key={r.uid} style={styles.row}>
          <View style={[styles.dot, { backgroundColor: r.state === 'firing' ? '#F2495C' : '#FF9830' }]} />
          <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>{r.name}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
