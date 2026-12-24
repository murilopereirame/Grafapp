import { router } from 'expo-router';
import { useState } from 'react';
import { SectionList, View } from 'react-native';

import { openLink } from '@/charts/data-panels';
import { ConnectionSwitcher } from '@/components/connection-switcher';
import { ScreenHeader } from '@/components/header-actions';
import { ListRow } from '@/components/list-row';
import { LoadError, RequireConnection } from '@/components/screen';
import { useSearch } from '@/components/use-search';
import type { AlertRule } from '@/grafana/types';
import { fromNow } from '@/grafana/units';
import { useAlertRules } from '@/lib/queries';
import { useClient, useConnections } from '@/store/connections';
import { Loading, Message, Text } from '@/ui/basics';
import type { IconName } from '@/ui/icon';
import { useTheme } from '@/ui/theme';

const GROUPS: { title: string; states: string[]; icon: IconName; color: string }[] = [
  { title: 'Firing', states: ['firing'], icon: 'warning', color: '#F2495C' },
  { title: 'Pending', states: ['pending', 'recovering'], icon: 'clock', color: '#FF9830' },
  { title: 'Not working', states: ['error', 'nodata'], icon: 'offline', color: '#FF9830' },
];
const NORMAL = { title: 'Normal', icon: 'done' as IconName, color: '#56A64B' };

function group(rules: AlertRule[], query: string) {
  const needle = query.trim().toLowerCase();
  const found = rules.filter((r) => `${r.name} ${r.folder} ${Object.values(r.labels).join(' ')}`.toLowerCase().includes(needle));
  const known = GROUPS.flatMap((g) => g.states);
  return [
    ...GROUPS.map((g) => ({ ...g, data: found.filter((r) => g.states.includes(r.state)) })),
    { ...NORMAL, data: found.filter((r) => !known.includes(r.state)) },
  ].filter((g) => g.data.length > 0);
}

export default function AlertsScreen() {
  const theme = useTheme();
  const client = useClient();
  const connectionId = useConnections((s) => s.activeId);
  const { data, error, isLoading, refetch } = useAlertRules();
  const { query, field } = useSearch('Search alert rules');
  const [refreshing, setRefreshing] = useState(false);

  const open = (rule: AlertRule) => {
    if (rule.dashboardUid && rule.panelId !== undefined) router.push({ pathname: '/panel/[uid]/[panelId]', params: { uid: rule.dashboardUid, panelId: String(rule.panelId), connection: connectionId! } });
    else if (rule.dashboardUid) router.push({ pathname: '/dashboard/[uid]', params: { uid: rule.dashboardUid, connection: connectionId! } });
    else if (client) openLink(client.webUrl(`/alerting/grafana/${rule.uid}/view`));
  };
  const detail = (rule: AlertRule) => {
    const since = rule.activeAt ? new Date(rule.activeAt).getTime() : NaN;
    return [rule.annotations.summary ?? rule.annotations.description, [rule.folder, since > 0 && rule.state !== 'inactive' ? `since ${fromNow(since)}` : ''].filter(Boolean).join(', ')].filter(Boolean).join('\n');
  };
  return (
    <>
      <ScreenHeader title="Alerts" />
      <RequireConnection>
        {error && !data ? <LoadError error={error} connectionId={connectionId} onRetry={() => void refetch()} /> : (
          <SectionList
            style={{ flex: 1, backgroundColor: theme.background }}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, width: '100%', maxWidth: 900, alignSelf: 'center' }}
            sections={group(data ?? [], query)}
            keyExtractor={(r, i) => r.uid || String(i)}
            stickySectionHeadersEnabled={false}
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); void refetch().finally(() => setRefreshing(false)); }}
            ListHeaderComponent={<View style={{ gap: 12, paddingTop: 8 }}>{field}<ConnectionSwitcher /></View>}
            ListEmptyComponent={isLoading ? <Loading label="Loading alert rules" /> : <Message icon="alerts" title={query ? 'No matches' : 'No alert rules'} detail={query ? undefined : 'Rules you create in Grafana Alerting show up here.'} />}
            renderSectionHeader={({ section }) => <Text variant="label" muted style={{ paddingTop: 22, paddingBottom: 8, paddingHorizontal: 4 }}>{`${section.title} (${section.data.length})`}</Text>}
            renderItem={({ item, index, section }) => <ListRow title={item.name} detail={detail(item)} icon={section.icon} iconColor={section.color} first={index === 0} last={index === section.data.length - 1} onPress={() => open(item)} />}
          />
        )}
      </RequireConnection>
    </>
  );
}
