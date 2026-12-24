import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';

import { ConnectionSwitcher } from '@/components/connection-switcher';
import { ScreenHeader } from '@/components/header-actions';
import { ListRow } from '@/components/list-row';
import { defaultCard } from '@/components/new-card';
import { LoadError } from '@/components/screen';
import { flattenPanels, panelTitle } from '@/grafana/layout';
import type { Dashboard, Panel, SearchHit } from '@/grafana/types';
import { allPanels } from '@/grafana/query';
import { initialVariables } from '@/grafana/variables';
import { useDashboard, useDashboards } from '@/lib/queries';
import { useConnections } from '@/store/connections';
import { type Container, type NewCard, useViews } from '@/store/views';
import { Chip, Loading, Message } from '@/ui/basics';
import { SearchField } from '@/ui/sheet';
import { useTheme } from '@/ui/theme';

const NOT_CARDS = /^(row|news|welcome|gettingstarted|dashlist)$/;

export default function AddCardScreen() {
  const theme = useTheme();
  const { container, id } = useLocalSearchParams<{ container: Container; id: string }>();
  const connectionId = useConnections((s) => s.activeId)!;
  const [picked, setPicked] = useState<{ connectionId: string; hit: SearchHit } | null>(null);
  // Switching to another Grafana leaves the dashboard that was open.
  const hit = picked?.connectionId === connectionId ? picked.hit : null;
  const [query, setQuery] = useState('');
  const dashboards = useDashboards();
  const dashboard = useDashboard(connectionId, hit?.uid);
  const needle = query.trim().toLowerCase();

  const finish = (card: NewCard) => {
    const { addCard } = useViews.getState();
    addCard(container, id, card);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const addPanel = (d: Dashboard, panel: Panel, title: string) => finish(defaultCard(container, {
    connectionId, dashboardUid: d.uid, dashboardTitle: d.title, panelId: panel.id, panelTitle: title, panelType: panel.type,
  }));

  const active = hit ? dashboard : dashboards;
  const titles = dashboard.data ? initialVariables(dashboard.data.templating?.list) : {};
  // Reading order, without the copies that a repeated panel makes.
  const order = dashboard.data ? flattenPanels({ ...dashboard.data, panels: allPanels(dashboard.data).map((p) => ({ ...p, repeat: undefined, collapsed: false, panels: undefined })) }, {}) : [];
  const rows: { key: string; title: string; detail?: string; icon: 'dashboards' | 'views' | 'alerts'; onPress: () => void }[] = hit
    ? order.filter((p) => !NOT_CARDS.test(p.type)).map((p) => {
      const title = panelTitle(p, dashboard.data!, titles) || `Untitled ${p.type}`;
      return { key: String(p.id), title, detail: p.type, icon: 'views', onPress: () => addPanel(dashboard.data!, p, title) };
    })
    : [
      { key: 'alerts', title: 'Alert summary', detail: 'How many rules are firing, pending, and normal', icon: 'alerts', onPress: () => finish({ kind: 'alerts', connectionId, size: 'small' }) },
      ...(dashboards.data ?? []).map((h) => ({ key: h.uid, title: h.title, detail: h.folderTitle, icon: 'dashboards' as const, onPress: () => { setPicked({ connectionId, hit: h }); setQuery(''); } })),
    ];
  const shown = rows.filter((r) => `${r.title} ${r.detail ?? ''}`.toLowerCase().includes(needle));

  return (
    <>
      <ScreenHeader sheet title={hit ? 'Choose a panel' : 'Add card'} />
      {active.error && !active.data ? <LoadError error={active.error} connectionId={connectionId} onRetry={() => void active.refetch()} /> : (
        <FlatList
          key={hit?.uid ?? 'dashboards'}
          style={{ flex: 1, backgroundColor: theme.background }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, width: '100%', maxWidth: 760, alignSelf: 'center' }}
          data={shown}
          keyExtractor={(r) => r.key}
          ListHeaderComponent={
            <View style={{ gap: 12, paddingBottom: 16 }}>
              {hit ? <View style={{ flexDirection: 'row' }}><Chip icon="back" label={hit.title} accessibilityLabel="Back to dashboards" onPress={() => { setPicked(null); setQuery(''); }} /></View> : <ConnectionSwitcher />}
              <SearchField key={hit?.uid ?? 'all'} value={query} onChange={setQuery} placeholder={hit ? 'Search panels' : 'Search dashboards'} />
            </View>
          }
          ListEmptyComponent={active.isLoading ? <Loading /> : <Message icon="search" title={needle ? 'No matches' : 'Nothing to add here'} />}
          renderItem={({ item, index }) => <ListRow title={item.title} detail={item.detail} icon={item.icon} first={index === 0} last={index === shown.length - 1} onPress={item.onPress} />}
        />
      )}
    </>
  );
}
