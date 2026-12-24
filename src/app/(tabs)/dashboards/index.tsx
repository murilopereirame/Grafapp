import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, SectionList, View } from 'react-native';

import { ConnectionSwitcher } from '@/components/connection-switcher';
import { ScreenHeader } from '@/components/header-actions';
import { ListRow } from '@/components/list-row';
import { LoadError, RequireConnection } from '@/components/screen';
import { useSearch } from '@/components/use-search';
import type { SearchHit } from '@/grafana/types';
import { useDashboards } from '@/lib/queries';
import { useConnections } from '@/store/connections';
import { Loading, Message, Text } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

/** Starred dashboards first, then one section per folder. */
function group(hits: SearchHit[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = hits.filter((h) => {
    const text = `${h.title} ${h.folderTitle ?? ''} ${h.tags.join(' ')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const folders = new Map<string, SearchHit[]>();
  for (const hit of found) {
    const name = hit.folderTitle ?? 'Dashboards';
    folders.set(name, [...(folders.get(name) ?? []), hit]);
  }
  const sections = [...folders].sort(([a], [b]) => a.localeCompare(b)).map(([title, data]) => ({ title, data }));
  const starred = found.filter((h) => h.isStarred);
  return starred.length > 0 ? [{ title: 'Starred', data: starred }, ...sections] : sections;
}

export default function DashboardsScreen() {
  const theme = useTheme();
  const connectionId = useConnections((s) => s.activeId);
  const { data, error, isLoading, isRefetching, refetch } = useDashboards();
  const { query, field } = useSearch('Search dashboards');
  const [pulled, setPulled] = useState(false);
  const sections = group(data ?? [], query);

  return (
    <>
      <ScreenHeader title="Dashboards" actions={[{ icon: 'refresh', label: 'Refresh', onPress: () => void refetch(), hidden: Platform.OS !== 'web' || !connectionId }]} />
      <RequireConnection>
        {error && !data ? <LoadError error={error} connectionId={connectionId} onRetry={() => void refetch()} /> : (
          <SectionList
            style={{ flex: 1, backgroundColor: theme.background }}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40, width: '100%', maxWidth: 900, alignSelf: 'center' }}
            sections={sections}
            keyExtractor={(h, i) => `${h.uid}:${i}`}
            stickySectionHeadersEnabled={false}
            keyboardDismissMode="on-drag"
            refreshing={pulled && isRefetching}
            onRefresh={() => { setPulled(true); void refetch().finally(() => setPulled(false)); }}
            ListHeaderComponent={<View style={{ gap: 12, paddingTop: 8 }}>{field}<ConnectionSwitcher /></View>}
            ListEmptyComponent={isLoading ? <Loading label="Loading dashboards" /> : <Message icon="dashboards" title={query ? 'No matches' : 'No dashboards here'} detail={query ? 'Try part of a title, folder, or tag.' : "Either there are none, or this account can't see them. Check its role in Grafana."} />}
            renderSectionHeader={({ section }) => <Text variant="label" muted style={{ paddingTop: 22, paddingBottom: 8, paddingHorizontal: 4 }}>{section.title}</Text>}
            renderItem={({ item, index, section }) => (
              <ListRow title={item.title} detail={item.tags.join(', ')} icon={item.isStarred ? 'star' : 'dashboards'} first={index === 0} last={index === section.data.length - 1}
                onPress={() => router.push({ pathname: '/dashboard/[uid]', params: { uid: item.uid, connection: connectionId! } })} />
            )}
          />
        )}
      </RequireConnection>
    </>
  );
}
