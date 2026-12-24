import { Box, Column, getMaterialColors, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';

import type { WidgetContent, WidgetProps } from './types';

/** Everything has to be declared inside: only this function's body reaches the widget. */
const SlotWidget = (props: WidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const colors = getMaterialColors({ scheme: environment.colorScheme });
  let content: WidgetContent | undefined;
  try {
    content = JSON.parse(props.data);
  } catch {
    // Nothing saved yet, so the message below is shown.
  }
  const frame = (url: string) => [fillMaxSize(), background(colors.surfaceContainer), cornerRadius(24), openURL(url), paddingAll(16)];
  if (!content || content.problem || content.rows.length === 0) {
    const text = !content ? 'Set up this widget in Grafapp' : (content.problem ?? 'Add cards in Grafapp');
    return <Column modifiers={frame('grafapp:///widgets')} verticalArrangement="center"><Text color={colors.onSurfaceVariant} style={{ fontSize: 14 }}>{text}</Text></Column>;
  }

  // Widgets can't draw charts, so a trend is a row of bars. A row holds ten children at most, hence the groups.
  const bars = (values: number[], color: string, tall: number) => {
    const count = 16;
    const picked = values.length <= count ? values : Array.from({ length: count }, (_, i) => values[Math.floor(((i + 1) * values.length) / count) - 1]);
    const min = Math.min(...picked);
    const span = Math.max(...picked) - min || 1;
    const groups = [picked.slice(0, 8), picked.slice(8)];
    return (
      <Row verticalAlignment="bottom" modifiers={[height(tall)]}>
        {groups.map((group, g) => (
          <Row key={g} verticalAlignment="bottom">
            {group.map((v, i) => (
              <Box key={i} modifiers={[size(6, tall)]} contentAlignment="bottomStart">
                <Box modifiers={[size(4, Math.max(3, Math.round((tall * (0.12 + (0.88 * (v - min)) / span))))), background(color), cornerRadius(2)]} />
              </Box>
            ))}
          </Row>
        ))}
      </Row>
    );
  };

  const { rows, name, updated, url } = content;
  if (rows.length === 1) {
    const [row] = rows;
    return (
      <Column modifiers={frame(url)}>
        <Text color={colors.onSurfaceVariant} maxLines={1} style={{ fontSize: 14, fontWeight: '500' }}>{row.title}</Text>
        <Text color={colors.onSurface} maxLines={1} style={{ fontSize: row.value.length > 8 ? 22 : 30, fontWeight: 'bold' }}>{row.value}</Text>
        <Spacer modifiers={[height(6)]} />
        {row.spark.length > 1 ? bars(row.spark, row.color, 32) : <Box modifiers={[size(32, 6), background(row.color), cornerRadius(3)]} />}
        <Spacer modifiers={[height(6)]} />
        <Text color={colors.onSurfaceVariant} maxLines={1} style={{ fontSize: 11 }}>{updated}</Text>
      </Column>
    );
  }
  return (
    <Column modifiers={frame(url)}>
      <Text color={colors.onSurfaceVariant} maxLines={1} style={{ fontSize: 12, fontWeight: '500' }}>{`${name}, ${updated}`}</Text>
      {rows.slice(0, 8).map((row, i) => (
        <Row key={i} verticalAlignment="center" modifiers={[fillMaxWidth(), height(30)]}>
          <Box modifiers={[size(8, 8), background(row.color), cornerRadius(4)]} />
          <Spacer modifiers={[width(8)]} />
          <Text color={colors.onSurface} maxLines={1} style={{ fontSize: 15, fontWeight: 'bold' }}>{row.value}</Text>
          <Spacer modifiers={[width(8)]} />
          <Text color={colors.onSurfaceVariant} maxLines={1} style={{ fontSize: 14 }}>{row.title}</Text>
        </Row>
      ))}
    </Column>
  );
};

export const slots = [
  createWidget<WidgetProps>('GrafanaSlot1', SlotWidget, { data: '' }),
  createWidget<WidgetProps>('GrafanaSlot2', SlotWidget, { data: '' }),
  createWidget<WidgetProps>('GrafanaSlot3', SlotWidget, { data: '' }),
  createWidget<WidgetProps>('GrafanaSlot4', SlotWidget, { data: '' }),
];
