import { router, useLocalSearchParams } from 'expo-router';
import { Platform } from 'react-native';

import { ScreenHeader } from '@/components/header-actions';
import { reducerLabel } from '@/grafana/reduce';
import { confirmDelete } from '@/lib/confirm';
import { type Card, MAX_WIDGET_CARDS, useViews } from '@/store/views';
import { Message } from '@/ui/basics';
import { Action, Field, Form, Link, Section } from '@/ui/form';

const cardLabel = (card: Card) => card.title || (card.kind === 'alerts' ? 'Alert summary' : card.panelTitle);
const cardDetail = (card: Card) => (card.kind === 'alerts' ? 'Firing, pending, and normal rules' : `${card.kind === 'value' ? reducerLabel(card.reducer) : 'All values'}, ${card.dashboardTitle}`);

export default function WidgetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { widgets, renameWidget, deleteWidget, moveWidget } = useViews();
  const index = widgets.findIndex((w) => w.id === id);
  const widget = widgets[index];
  if (!widget) return <><ScreenHeader title="Widget" /><Message icon="widget" title="This widget was deleted" /></>;
  return (
    <>
      <ScreenHeader title={widget.name} />
      <Form>
        <Section><Field label="Name" value={widget.name} onChange={(name) => renameWidget(id, name)} /></Section>
        <Section title="Cards" footer="Small widgets show the first card. Larger ones show as many as fit.">
          {widget.cards.map((card) => (
            <Link key={card.id} label={cardLabel(card)} detail={cardDetail(card)} onPress={() => router.push({ pathname: '/card/[container]/[id]/[cardId]', params: { container: 'widget', id, cardId: card.id } })} />
          ))}
          <Action label="Add card" disabled={widget.cards.length >= MAX_WIDGET_CARDS} onPress={() => router.push({ pathname: '/add-card', params: { container: 'widget', id } })} />
        </Section>
        {Platform.OS === 'android' && index > 0 && <Section footer={`This is widget ${index + 1}.`}><Action label={`Make it widget ${index}`} onPress={() => moveWidget(id, -1)} /></Section>}
        <Section>
          <Action label="Delete widget" destructive onPress={() => confirmDelete(`Delete “${widget.name}”?`, 'Copies on your home screen will go blank.', 'Delete', () => { router.back(); deleteWidget(id); })} />
        </Section>
      </Form>
    </>
  );
}
