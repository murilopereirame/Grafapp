import { AccessoryWidgetBackground, Button, type ButtonProps, Chart, HStack, Image, Link, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel, background, buttonStyle, containerBackground, contentShape, cornerRadius, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, padding, shapes, widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import type { ComponentType } from 'react';
import { PlatformColor } from 'react-native';

import type { IosWidgetData, WidgetCard, WidgetContent, WidgetProps } from './types';

type Configuration = { widget?: string };

/** Everything has to be declared inside: only this function's body reaches the widget extension. */
const GrafanaWidget = (props: WidgetProps, environment: WidgetEnvironment<Configuration>) => {
  'widget';
  const family = environment.widgetFamily ?? 'systemSmall';
  const accessory = family.startsWith('accessory');
  const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
  const surface = containerBackground(accessory ? '#00000000' : PlatformColor('systemBackground'), 'widget');
  // Larger than any widget, so it means "all there is".
  const fill = frame({ maxWidth: 2000, maxHeight: 2000 });
  const wide = frame({ maxWidth: 2000, alignment: 'leading' });

  // Handled by WidgetsRefresh.swift, which reads Grafana again before the widget is redrawn.
  const RefreshButton = Button as ComponentType<ButtonProps & { target: string }>;
  const refresh = (updated: string) => (
    <RefreshButton target="refresh" modifiers={[buttonStyle('plain'), accessibilityLabel(`Refresh. Updated at ${updated}`)]}>
      <HStack spacing={3} modifiers={[secondary, padding({ vertical: 3, leading: 10 }), contentShape(shapes.rectangle())]}>
        <Text modifiers={[font({ size: 10 }), lineLimit(1)]}>{updated}</Text>
        <Image systemName="arrow.clockwise" size={10} />
      </HStack>
    </RefreshButton>
  );

  let data: IosWidgetData = { widgets: {} };
  try {
    data = JSON.parse(props.data);
  } catch {
    // Nothing saved yet, so the message below is shown.
  }
  const picked = environment.configuration?.widget;
  const content: WidgetContent | undefined = (picked && data.widgets[picked]) || data.widgets[data.first ?? ''];
  // Content saved by an older version of the app has no cards.
  if (!content?.cards || content.cards.length === 0) {
    const text = !content ? 'Set up widgets in Grafapp' : (content.problem ?? (content.cards ? 'Add cards in Grafapp' : 'Open Grafapp to update'));
    return (
      <VStack spacing={4} modifiers={[padding({ all: accessory ? 0 : 14 }), surface, widgetURL('grafapp:///widgets')]}>
        <Text modifiers={[font({ size: accessory ? 11 : 13 }), secondary, minimumScaleFactor(0.7)]}>{text}</Text>
        {!accessory && content?.problem ? refresh(content.updated) : null}
      </VStack>
    );
  }

  const { cards, name, updated } = content;
  const main = cards[0];

  if (family === 'accessoryInline') return <Text modifiers={[surface, widgetURL(main.url)]}>{`${main.title} ${main.value}`}</Text>;
  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[surface, widgetURL(main.url)]}>
        <AccessoryWidgetBackground />
        <VStack spacing={0} modifiers={[padding({ all: 4 })]}>
          <Text modifiers={[font({ size: 17, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.4)]}>{main.value}</Text>
          <Text modifiers={[font({ size: 9 }), lineLimit(1), minimumScaleFactor(0.7)]}>{main.title}</Text>
        </VStack>
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    const min = Math.min(...main.spark);
    const span = Math.max(...main.spark) - min || 1;
    return (
      <VStack alignment="leading" spacing={1} modifiers={[surface, widgetURL(main.url)]}>
        {cards.length > 1
          ? cards.slice(0, 3).map((card, i) => (
            <HStack key={i}>
              <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{card.title}</Text>
              <Spacer />
              <Text modifiers={[font({ size: 13, weight: 'bold' }), lineLimit(1)]}>{card.value}</Text>
            </HStack>
          ))
          : [
            <Text key="title" modifiers={[font({ size: 12 }), lineLimit(1)]}>{main.title}</Text>,
            <Text key="value" modifiers={[font({ size: 20, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.5)]}>{main.value}</Text>,
            // Scaled to fill the height, since the chart would otherwise start at zero.
            main.spark.length > 1
              ? <Chart key="chart" type="line" data={main.spark.map((v, x) => ({ x, y: 0.08 + (0.92 * (v - min)) / span }))} lineStyle={{ color: main.color, width: 2, pointSize: 0 }} modifiers={[frame({ height: 16 })]} />
              : null,
          ]}
      </VStack>
    );
  }

  // Drawn by DrawingView.swift.
  const DrawingView = 'DrawingView' as unknown as ComponentType<{ drawing: string; modifiers: object[] }>;
  const drawing = (card: WidgetCard) => <DrawingView drawing={JSON.stringify(card.drawing)} modifiers={[fill, accessibilityLabel(card.value)]} />;
  const small = family === 'systemSmall';

  if (small || cards.length === 1) {
    return (
      <VStack alignment="leading" spacing={small ? 4 : 6} modifiers={[padding({ all: 14 }), surface, widgetURL(main.url)]}>
        <HStack spacing={4}>
          <Text modifiers={[font({ size: small ? 12 : 14, weight: 'semibold' }), lineLimit(1), wide]}>{main.title}</Text>
          {small ? null : refresh(updated)}
        </HStack>
        {drawing(main)}
        {small ? <HStack><Spacer />{refresh(updated)}</HStack> : null}
      </VStack>
    );
  }

  // How many cards go in each row, by how many there are.
  const layouts: Record<string, number[][]> = {
    systemMedium: [[1], [2]],
    systemLarge: [[1], [1, 1], [1, 2], [2, 2], [1, 2, 2], [2, 2, 2]],
    systemExtraLarge: [[1], [2], [3], [2, 2], [2, 3], [3, 3]],
  };
  const layout = layouts[family] ?? layouts.systemLarge;
  const rows = layout[Math.min(cards.length, layout.length) - 1];
  return (
    <VStack spacing={6} modifiers={[padding({ all: 12 }), surface, widgetURL('grafapp:///')]}>
      <HStack spacing={4} modifiers={[padding({ horizontal: 4 })]}>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), lineLimit(1), wide]}>{name}</Text>
        {refresh(updated)}
      </HStack>
      {rows.map((count, r) => {
        const start = rows.slice(0, r).reduce((sum, n) => sum + n, 0);
        return (
          <HStack key={r} spacing={8} modifiers={[fill]}>
            {cards.slice(start, start + count).map((card, i) => (
              <Link key={i} destination={card.url}>
                <VStack alignment="leading" spacing={3} modifiers={[padding({ all: 8 }), fill, background('#8E8E9322'), cornerRadius(12)]}>
                  <Text modifiers={[font({ size: 11, weight: 'medium' }), secondary, lineLimit(1), wide]}>{card.title}</Text>
                  {drawing(card)}
                </VStack>
              </Link>
            ))}
          </HStack>
        );
      })}
    </VStack>
  );
};

export default createWidget<WidgetProps, Configuration>('GrafanaWidget', GrafanaWidget, { data: '' });
