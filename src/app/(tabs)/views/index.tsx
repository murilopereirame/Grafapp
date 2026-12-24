import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList } from 'react-native';

import { ScreenHeader } from '@/components/header-actions';
import { ListRow } from '@/components/list-row';
import { NameSheet } from '@/components/name-sheet';
import { Centered, RequireConnection } from '@/components/screen';
import { HOME, useViews } from '@/store/views';
import { Message } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

export default function ViewsScreen() {
  const theme = useTheme();
  const views = useViews((s) => s.views).filter((v) => v.id !== HOME);
  const [naming, setNaming] = useState(false);
  return (
    <>
      <ScreenHeader title="Views" actions={[{ icon: 'add', label: 'New view', onPress: () => setNaming(true) }]} />
      <RequireConnection>
        {views.length === 0 ? (
          <Centered><Message icon="views" title="No views yet" detail="A view collects cards from different dashboards, and even different Grafana instances, on one screen." action="New view" onAction={() => setNaming(true)} /></Centered>
        ) : (
          <FlatList
            style={{ flex: 1, backgroundColor: theme.background }}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ padding: 16, width: '100%', maxWidth: 900, alignSelf: 'center' }}
            data={views}
            keyExtractor={(v) => v.id}
            renderItem={({ item, index }) => (
              <ListRow title={item.name} detail={`${item.cards.length} ${item.cards.length === 1 ? 'card' : 'cards'}`} icon="views" first={index === 0} last={index === views.length - 1}
                onPress={() => router.push({ pathname: '/view/[id]', params: { id: item.id } })} />
            )}
          />
        )}
      </RequireConnection>
      {naming && <NameSheet title="New view" action="Create" onClose={() => setNaming(false)}
        onSubmit={(name) => router.push({ pathname: '/view/[id]', params: { id: useViews.getState().createView(name) } })} />}
    </>
  );
}
