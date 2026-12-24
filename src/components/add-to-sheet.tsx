import { router } from 'expo-router';
import { useRef, useState } from 'react';

import { type Container, MAX_WIDGET_CARDS, type PanelSource, useViews } from '@/store/views';
import { SelectSheet } from '@/ui/sheet';
import { isWeb } from '@/ui/theme';

import { NameSheet } from './name-sheet';
import { defaultCard } from './new-card';

/** Puts the panel being looked at into a view or widget. Mount it only while it's needed. */
export function AddToSheet({ card, onClose }: { card: PanelSource & { connectionId: string }; onClose: () => void }) {
  const { views, widgets, addCard, createView } = useViews();
  const [naming, setNaming] = useState(false);
  const continuing = useRef(false);
  const add = (container: Container, id: string) => {
    addCard(container, id, defaultCard(container, card));
    if (container === 'widget') router.push({ pathname: '/widgets/[id]', params: { id } });
    else if (id === views[0].id) router.navigate('/');
    else router.push({ pathname: '/view/[id]', params: { id } });
  };
  if (naming) return <NameSheet title="New view" action="Create and add" onClose={onClose} onSubmit={(name) => add('view', createView(name))} />;
  return (
    <SelectSheet
      title="Add to"
      visible
      selected={[]}
      // The sheet closes itself after a choice, which must not unmount the naming step.
      onClose={() => { if (!continuing.current) onClose(); }}
      onChange={([value]) => {
        if (value === 'new') {
          continuing.current = true;
          return setNaming(true);
        }
        const [container, id] = value.split(':') as [Container, string];
        add(container, id);
      }}
      options={[
        ...views.map((v) => ({ value: `view:${v.id}`, label: v.name })),
        { value: 'new', label: 'New view' },
        ...(isWeb ? [] : widgets.filter((w) => w.cards.length < MAX_WIDGET_CARDS).map((w) => ({ value: `widget:${w.id}`, label: w.name, detail: 'Home screen widget' }))),
      ]}
    />
  );
}
