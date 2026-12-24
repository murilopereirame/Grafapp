import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { layoutCards } from '@/grafana/layout';
import { confirmDelete } from '@/lib/confirm';
import { tick } from '@/lib/haptics';
import { queryClient } from '@/lib/queries';
import { useConnections } from '@/store/connections';
import { type Card, HOME, useViews } from '@/store/views';
import { Button, IconButton, Message, Text } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

import { Canvas } from './canvas';
import { CardTile } from './card-tile';
import { ScreenHeader } from './header-actions';
import { NameSheet } from './name-sheet';
import { Centered, RequireConnection } from './screen';

const NEXT_SIZE = { small: 'wide', wide: 'large', large: 'small' } as const;

/** Home and custom views: cards from any dashboard, in the order the person chose. */
export function CardsScreen({ id }: { id: string }) {
  const theme = useTheme();
  const view = useViews((s) => s.views.find((v) => v.id === id));
  const connected = useConnections((s) => s.connections.length > 0);
  const { moveCard, updateCard, renameView, deleteView } = useViews.getState();
  const [editing, setEditing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (!view) return <><ScreenHeader title="View" /><Centered><Message icon="views" title="This view was deleted" action="All views" onAction={() => router.replace('/views')} /></Centered></>;
  const add = () => router.push({ pathname: '/add-card', params: { container: 'view', id } });
  const refresh = async () => {
    setRefreshing(true);
    await queryClient.invalidateQueries({ predicate: (q) => ['panel', 'alerts', 'dashboard'].includes(String(q.queryKey[0])) });
    setRefreshing(false);
  };
  const toolbar = (card: Card) => (
    <>
      <IconButton icon="earlier" label="Move earlier" size={20} disabled={view.cards[0].id === card.id} onPress={() => { tick(); moveCard('view', id, card.id, -1); }} />
      <IconButton icon="later" label="Move later" size={20} disabled={view.cards.at(-1)!.id === card.id} onPress={() => { tick(); moveCard('view', id, card.id, 1); }} />
      <IconButton icon="size" label="Change size" size={20} onPress={() => { tick(); updateCard('view', id, card.id, { size: NEXT_SIZE[card.size] }); }} />
      <IconButton icon="edit" label="Edit card" size={20} onPress={() => router.push({ pathname: '/card/[container]/[id]/[cardId]', params: { container: 'view', id, cardId: card.id } })} />
    </>
  );
  const hasCards = view.cards.length > 0;

  return (
    <>
      <ScreenHeader title={view.name} actions={[
        { icon: 'refresh', label: 'Refresh', onPress: () => void refresh(), hidden: !hasCards || editing },
        { icon: 'add', label: 'Add card', onPress: add, hidden: !connected },
        { icon: editing ? 'done' : 'edit', label: editing ? 'Done' : 'Edit', onPress: () => setEditing(!editing), hidden: !hasCards && id === HOME },
      ]} />
      <RequireConnection>
        {!hasCards && !editing ? (
          <Centered>
            <Message icon="views" title={id === HOME ? 'Make this screen yours' : 'This view is empty'} detail="Add panels, single values, or an alert summary from any of your dashboards." action="Add card" onAction={add} />
          </Centered>
        ) : (
          <Canvas
            layout={(width) => layoutCards(view.cards, width)}
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            header={() => <View style={{ height: 8 }} />}
            render={({ item, width, height }, visible) => <CardTile card={item} width={width} height={height} visible={visible} toolbar={editing ? toolbar(item) : undefined} />}
            footer={editing && (
              <View style={{ alignItems: 'center', gap: 12, padding: 24 }}>
                {id !== HOME && (
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <Button secondary label="Rename view" onPress={() => setRenaming(true)} />
                    <Button secondary label="Delete view" onPress={() => confirmDelete(`Delete “${view.name}”?`, 'Your dashboards in Grafana stay as they are.', 'Delete', () => { deleteView(id); router.replace('/views'); })} />
                  </View>
                )}
                {hasCards && <Text variant="label" style={{ color: theme.textMuted }}>Use the arrows to reorder cards and the pencil to change or remove one.</Text>}
              </View>
            )}
          />
        )}
      </RequireConnection>
      {renaming && <NameSheet title="Rename view" initial={view.name} action="Save" onClose={() => setRenaming(false)} onSubmit={(name) => renameView(id, name)} />}
    </>
  );
}
