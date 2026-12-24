import { AccessoryWidgetBackground, Chart, HStack, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, frame, lineLimit, minimumScaleFactor, monospacedDigit, padding, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget, type WidgetEnvironment } from 'expo-widgets';
import { PlatformColor } from 'react-native';

import type { IosWidgetData, WidgetContent, WidgetProps } from './types';

type Configuration = { widget?: string };

/** Everything has to be declared inside: only this function's body reaches the widget extension. */
const GrafanaWidget = (props: WidgetProps, environment: WidgetEnvironment<Configuration>) => {
  'widget';
  const family = environment.widgetFamily ?? 'systemSmall';
  const accessory = family.startsWith('accessory');
  const secondary = foregroundStyle({ type: 'hierarchical', style: 'secondary' });
  const surface = containerBackground(accessory ? '#00000000' : PlatformColor('systemBackground'), 'widget');

  let data: IosWidgetData = { widgets: {} };
  try {
    data = JSON.parse(props.data);
  } catch {
    // Nothing saved yet, so the message below is shown.
  }
  const picked = environment.configuration?.widget;
  const content: WidgetContent | undefined = (picked && data.widgets[picked]) || data.widgets[data.first ?? ''];
  if (!content || content.problem || content.rows.length === 0) {
    const text = !content ? 'Set up widgets in Grafapp' : (content.problem ?? 'Add cards in Grafapp');
    return (
      <VStack modifiers={[surface, widgetURL('grafapp:///widgets')]}>
        <Text modifiers={[font({ size: accessory ? 11 : 13 }), secondary, minimumScaleFactor(0.7)]}>{text}</Text>
      </VStack>
    );
  }

  const { rows, name, updated } = content;
  // Grafana's colors are too pale for text on a light background, where the chart alone carries them.
  const ink = (color: string) => (environment.colorScheme === 'dark' ? [foregroundStyle(color)] : []);
  const link = widgetURL(content.url);
  const main = rows[0];
  // Scaled to fill the height, since the chart would otherwise start at zero.
  const chart = (values: number[], color: string, height?: number) => {
    const min = Math.min(...values);
    const span = Math.max(...values) - min || 1;
    const points = values.map((v, x) => ({ x, y: 0.08 + (0.92 * (v - min)) / span }));
    return <Chart type="line" data={points} lineStyle={{ color, width: 2, pointSize: 0 }} modifiers={height ? [frame({ height })] : []} />;
  };

  if (family === 'accessoryInline') return <Text modifiers={[surface, link]}>{`${main.title} ${main.value}`}</Text>;
  if (family === 'accessoryCircular') {
    return (
      <ZStack modifiers={[surface, link]}>
        <AccessoryWidgetBackground />
        <VStack spacing={0} modifiers={[padding({ all: 4 })]}>
          <Text modifiers={[font({ size: 17, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.4)]}>{main.value}</Text>
          <Text modifiers={[font({ size: 9 }), lineLimit(1), minimumScaleFactor(0.7)]}>{main.title}</Text>
        </VStack>
      </ZStack>
    );
  }
  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[surface, link]}>
        {rows.length > 1
          ? rows.slice(0, 3).map((row, i) => (
            <HStack key={i}>
              <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{row.title}</Text>
              <Spacer />
              <Text modifiers={[font({ size: 13, weight: 'bold' }), lineLimit(1)]}>{row.value}</Text>
            </HStack>
          ))
          : [
            <Text key="title" modifiers={[font({ size: 12 }), lineLimit(1)]}>{main.title}</Text>,
            <Text key="value" modifiers={[font({ size: 20, weight: 'bold' }), lineLimit(1), minimumScaleFactor(0.5)]}>{main.value}</Text>,
            ...(main.spark.length > 1 ? [<HStack key="chart">{chart(main.spark, main.color, 16)}</HStack>] : []),
          ]}
      </VStack>
    );
  }

  if (family === 'systemSmall' || rows.length === 1) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[surface, link]}>
        <Text modifiers={[font({ size: 13, weight: 'medium' }), secondary, lineLimit(2)]}>{main.title}</Text>
        <Text modifiers={[font({ size: family === 'systemLarge' ? 44 : 30, weight: 'bold', design: 'rounded' }), ...ink(main.color), monospacedDigit(), lineLimit(1), minimumScaleFactor(0.4)]}>{main.value}</Text>
        {main.spark.length > 1 ? chart(main.spark, main.color) : <Spacer />}
        <Text modifiers={[font({ size: 10 }), secondary, lineLimit(1)]}>{updated}</Text>
      </VStack>
    );
  }

  const large = family !== 'systemMedium';
  return (
    <VStack alignment="leading" spacing={large ? 12 : 6} modifiers={[surface, link]}>
      <HStack>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), lineLimit(1)]}>{name}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 10 }), secondary]}>{updated}</Text>
      </HStack>
      {rows.slice(0, large ? 7 : 3).map((row, i) => (
        <HStack key={i} spacing={10}>
          <Text modifiers={[font({ size: 14 }), secondary, lineLimit(1)]}>{row.title}</Text>
          <Spacer />
          {row.spark.length > 1 && <HStack modifiers={[frame({ width: 64, height: large ? 26 : 20 })]}>{chart(row.spark, row.color, large ? 26 : 20)}</HStack>}
          <Text modifiers={[font({ size: 16, weight: 'bold', design: 'rounded' }), ...ink(row.color), monospacedDigit(), lineLimit(1)]}>{row.value}</Text>
        </HStack>
      ))}
      <Spacer />
    </VStack>
  );
};

export default createWidget<WidgetProps, Configuration>('GrafanaWidget', GrafanaWidget, { data: '' });
