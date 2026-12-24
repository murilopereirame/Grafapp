import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';

import { CardTile } from '@/components/card-tile';
import { ScreenHeader } from '@/components/header-actions';
import { VariableChips } from '@/components/variable-bar';
import { REDUCERS } from '@/grafana/reduce';
import { seriesNames } from '@/grafana/summary';
import { describeRange, RANGE_PRESETS } from '@/grafana/time';
import type { TimeRange } from '@/grafana/types';
import { useDashboard, usePanelData } from '@/lib/queries';
import { DEFAULT_RANGE, resolveCard } from '@/store/cards';
import { type Card, type Container, type PanelCard, useViews, type ValueCard } from '@/store/views';
import { Message } from '@/ui/basics';
import { Action, Choice, Field, Form, Section } from '@/ui/form';
import { useTheme } from '@/ui/theme';

const rangeKey = (r: TimeRange) => `${r.from}|${r.to}`;
const SAVED = 'saved';

export default function CardScreen() {
  const { container, id, cardId } = useLocalSearchParams<{ container: Container; id: string; cardId: string }>();
  const card = useViews((s) => (container === 'widget' ? s.widgets : s.views).find((x) => x.id === id)?.cards.find((c) => c.id === cardId));
  if (!card) return <><ScreenHeader sheet title="Card" /><Message icon="views" title="This card was removed" /></>;
  return <CardEditor container={container} id={id} card={card} />;
}

function CardEditor({ container, id, card }: { container: Container; id: string; card: Card }) {
  const theme = useTheme();
  const window = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const { updateCard, removeCard } = useViews.getState();
  const update = (patch: Partial<Card>) => updateCard(container, id, card.id, patch);
  const inView = container === 'view';
  const previewWidth = Math.min(width - 32, card.size === 'small' && inView ? 190 : 420);
  const previewHeight = card.size === 'large' && inView ? Math.min(280, window.height * 0.35) : 150;

  return (
    <>
      <ScreenHeader sheet title="Edit card" />
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ alignItems: 'center', paddingVertical: 12 }} pointerEvents="none">
          {width > 0 && <CardTile card={card} width={previewWidth} height={previewHeight} visible />}
        </View>
        {card.kind !== 'alerts' && <CardVariables card={card} onChange={update} />}
        <Form>
          <Section title="Card" footer={inView || card.kind !== 'panel' ? undefined : 'Widgets show a panel as a short list of values.'}>
            {card.kind !== 'alerts' && (
              <Choice label="Show" value={card.kind} options={[{ value: 'panel', label: inView ? 'Whole panel' : 'All values' }, { value: 'value', label: 'Single value' }]}
                onChange={(kind) => update((kind === 'value' ? { kind, reducer: 'reducer' in card ? card.reducer : 'lastNotNull' } : { kind: 'panel' }) as Partial<Card>)} />
            )}
            {inView && <Choice label="Size" value={card.size} options={[{ value: 'small', label: 'Small' }, { value: 'wide', label: 'Wide' }, { value: 'large', label: 'Large' }]} onChange={(size) => update({ size: size as Card['size'] })} />}
            <Field label="Title (optional)" value={card.title ?? ''} onChange={(title) => update({ title: title || undefined })} />
          </Section>
          {card.kind === 'value' && <ValueOptions card={card} onChange={update} />}
          {card.kind !== 'alerts' && <RangeOptions card={card} onChange={update} />}
          <Section>
            <Action label="Remove card" destructive onPress={() => { router.back(); removeCard(container, id, card.id); }} />
          </Section>
        </Form>
      </View>
    </>
  );
}

function ValueOptions({ card, onChange }: { card: ValueCard; onChange: (patch: Partial<ValueCard>) => void }) {
  const { data: dashboard } = useDashboard(card.connectionId, card.dashboardUid);
  let resolved;
  try {
    resolved = dashboard && resolveCard(card, dashboard);
  } catch {
    // The preview already says that the panel is gone.
  }
  const { data } = usePanelData({ connectionId: card.connectionId, dashboard, panel: resolved?.panel, range: resolved?.range ?? DEFAULT_RANGE, variables: resolved?.variables ?? {}, width: 300 });
  const names = data ? seriesNames(data.frames) : [];
  if (card.series && !names.includes(card.series)) names.push(card.series);
  return (
    <Section title="Value">
      <Choice label="Calculation" value={card.reducer} options={REDUCERS.map((r) => ({ value: r.id, label: r.label }))} onChange={(reducer) => onChange({ reducer })} />
      {names.length > 1 && <Choice label="Series" value={card.series ?? ''} options={[{ value: '', label: 'First one' }, ...names.map((n) => ({ value: n, label: n }))]} onChange={(series) => onChange({ series: series || undefined })} />}
    </Section>
  );
}

function RangeOptions({ card, onChange }: { card: PanelCard | ValueCard; onChange: (patch: Partial<PanelCard>) => void }) {
  const options = [{ value: SAVED, label: 'Same as dashboard' }, ...RANGE_PRESETS.map((p) => ({ value: rangeKey(p.range), label: p.label }))];
  const value = card.range ? rangeKey(card.range) : SAVED;
  if (!options.some((o) => o.value === value)) options.push({ value, label: describeRange(card.range!) });
  return (
    <Section title="Source">
      <Choice label="Time range" value={value} options={options} onChange={(v) => { const [from, to] = v.split('|'); onChange({ range: v === SAVED ? undefined : { from, to } }); }} />
      <Action label="Open dashboard" onPress={() => { router.back(); router.push({ pathname: '/dashboard/[uid]', params: { uid: card.dashboardUid, connection: card.connectionId } }); }} />
    </Section>
  );
}

function CardVariables({ card, onChange }: { card: PanelCard | ValueCard; onChange: (patch: Partial<PanelCard>) => void }) {
  const { data: dashboard } = useDashboard(card.connectionId, card.dashboardUid);
  if (!dashboard) return null;
  let resolved;
  try {
    resolved = resolveCard(card, dashboard);
  } catch {
    return null;
  }
  const definitions = dashboard.templating?.list ?? [];
  if (definitions.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 8, flexGrow: 1, justifyContent: 'center' }}>
      <VariableChips connectionId={card.connectionId} definitions={definitions} variables={resolved.variables} range={resolved.range} onChange={(variables) => onChange({ variables })} />
    </ScrollView>
  );
}
