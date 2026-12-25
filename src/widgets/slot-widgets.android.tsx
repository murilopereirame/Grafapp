import { Box, Column, getMaterialColors, Image, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, clickable, cornerRadius, fillMaxSize, height, openURL, padding, size, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetCard, WidgetContent, WidgetProps } from './types';

type SlotProps = WidgetProps & {
  /** Set while a refresh that was asked for in the widget is running. */
  refreshing?: boolean;
};

/** Everything has to be declared inside: only this function's body reaches the widget. */
const SlotWidget = (props: SlotProps, environment: WidgetEnvironment & { width?: number; height?: number }) => {
  'widget';
  const dark = environment.colorScheme === 'dark';
  const colors = getMaterialColors({ scheme: environment.colorScheme });
  let content: WidgetContent | undefined;
  try {
    content = JSON.parse(props.data);
  } catch {
    // Nothing saved yet, so the message below is shown.
  }

  const margin = 12;
  const across = Math.max(80, Math.floor(environment.width ?? 250) - margin * 2);
  const down = Math.max(60, Math.floor(environment.height ?? 180) - margin * 2);
  const page = (url: string) => [fillMaxSize(), background(colors.surfaceContainer), cornerRadius(24), openURL(url), padding(margin, margin, margin, margin)];

  // WidgetInteractionAction.kt runs the background update when this target is pressed.
  const HEADER = 24;
  const BUTTON = 64;
  const header = (title: string, updated: string) => (
    <Row verticalAlignment="center" modifiers={[size(across, HEADER)]}>
      <Text color={colors.onSurface} maxLines={1} modifiers={[width(across - BUTTON)]} style={{ fontSize: 13, fontWeight: '500' }}>{title}</Text>
      <Box contentAlignment="centerEnd" modifiers={[size(BUTTON, HEADER), Object.assign(clickable(() => ({ refreshing: true })), { target: 'refresh' })]}>
        <Text color={colors.onSurfaceVariant} maxLines={1} style={{ fontSize: 12 }}>{props.refreshing ? 'Updating…' : `${updated}  ↻`}</Text>
      </Box>
    </Row>
  );

  // Content saved by an older version of the app has no cards.
  if (!content?.cards || content.cards.length === 0) {
    const text = !content ? 'Set up this widget in Grafapp' : (content.problem ?? (content.cards ? 'Add cards in Grafapp' : 'Open Grafapp to update'));
    return (
      <Column modifiers={page('grafapp:///widgets')}>
        {content?.problem ? header(content.name, content.updated) : null}
        <Text color={colors.onSurfaceVariant} style={{ fontSize: 14 }}>{text}</Text>
      </Column>
    );
  }

  // Drawn by WidgetDrawing.kt.
  const drawing = (card: WidgetCard, w: number, h: number) => (
    <Image source={{ uri: `drawing:${JSON.stringify(Object.assign({ dark }, card.drawing))}` }} contentScale="fillBounds" contentDescription={`${card.title}: ${card.value}`} modifiers={[size(w, h)]} />
  );

  const { cards, name, updated } = content;
  const body = down - HEADER - 4;
  const columns = cards.length > 1 && across >= 230 ? 2 : 1;
  const lines = Math.max(1, Math.min(Math.ceil(cards.length / columns), Math.floor((body + 8) / 100)));
  if (cards.length === 1 || columns * lines === 1) {
    return (
      <Column modifiers={page(cards[0].url)}>
        {header(cards[0].title, updated)}
        <Spacer modifiers={[height(4)]} />
        {drawing(cards[0], across, body)}
      </Column>
    );
  }

  const gap = 8;
  const inset = 8;
  const label = 16;
  const tall = Math.floor((body - gap * (lines - 1)) / lines);
  return (
    <Column modifiers={page('grafapp:///')}>
      {header(name, updated)}
      <Spacer modifiers={[height(4)]} />
      {Array.from({ length: lines }, (_, line) => {
        const row = cards.slice(line * columns, (line + 1) * columns);
        const w = Math.floor((across - gap * (row.length - 1)) / row.length);
        return (
          <Column key={line}>
            {line > 0 ? <Spacer modifiers={[height(gap)]} /> : null}
            <Row>
              {row.map((card, i) => (
                <Row key={i}>
                  {i > 0 ? <Spacer modifiers={[width(gap)]} /> : null}
                  <Column modifiers={[size(w, tall), background(colors.surfaceContainerHighest), cornerRadius(14), openURL(card.url), padding(inset, inset, inset, inset)]}>
                    <Text color={colors.onSurfaceVariant} maxLines={1} modifiers={[size(w - inset * 2, label)]} style={{ fontSize: 11, fontWeight: '500' }}>{card.title}</Text>
                    {drawing(card, w - inset * 2, tall - inset * 2 - label)}
                  </Column>
                </Row>
              ))}
            </Row>
          </Column>
        );
      })}
    </Column>
  );
};

export const slots = [
  createWidget<SlotProps>('GrafanaSlot1', SlotWidget, { data: '' }),
  createWidget<SlotProps>('GrafanaSlot2', SlotWidget, { data: '' }),
  createWidget<SlotProps>('GrafanaSlot3', SlotWidget, { data: '' }),
  createWidget<SlotProps>('GrafanaSlot4', SlotWidget, { data: '' }),
];
