import { ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { contrastText, resolveColor } from '@/grafana/colors';
import { CLASSIC_PALETTE } from '@/grafana/colors';
import { downsample, summarize, type SummaryItem } from '@/grafana/summary';
import type { Frame, Panel } from '@/grafana/types';
import { Text } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

interface Props {
  frames: Frame[];
  panel: Panel;
  width: number;
  height: number;
}

export function Sparkline({ values, color, width, height, fill = true }: { values: number[]; color: string; width: number; height: number; fill?: boolean }) {
  const points = downsample(values, Math.max(2, Math.floor(width / 2)));
  if (points.length < 2 || width <= 0 || height <= 4) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const y = (v: number) => (max === min ? height / 2 : 2 + (1 - (v - min) / (max - min)) * (height - 4));
  const line = points.map((v, i) => `${i ? 'L' : 'M'}${((i / (points.length - 1)) * width).toFixed(1)},${y(v).toFixed(1)}`).join('');
  return (
    <Svg width={width} height={height} pointerEvents="none">
      {fill && <Path d={`${line}L${width},${height}L0,${height}Z`} fill={color} opacity={0.14} />}
      <Path d={line} stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

/** The largest font size at which `text` fits the box. */
const fit = (text: string, width: number, height: number, max = 56) => Math.max(12, Math.min(max, height, (width / Math.max(text.length, 1)) * 1.75));

export function Stat({ frames, panel, width, height }: Props) {
  const theme = useTheme();
  const items = summarize(frames, panel);
  const { colorMode = 'value', graphMode = 'area', textMode = 'auto' } = panel.options ?? {};
  const wide = width > height * 1.6;
  const visible = items.slice(0, 12);
  const columns = Math.max(1, wide ? Math.min(visible.length, Math.ceil(Math.sqrt((visible.length * width) / Math.max(height, 1) / 1.6))) : visible.length > 4 ? 2 : 1);
  const rows = Math.ceil(visible.length / columns);
  const gap = 6;
  const w = (width - gap * (columns - 1)) / columns;
  const h = (height - gap * (rows - 1)) / rows;

  return (
    <View style={{ width, height, flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {visible.map((item, i) => {
        const filled = colorMode === 'background' || colorMode === 'background_solid';
        const ink = filled ? contrastText(item.color) : colorMode === 'none' ? theme.text : item.color;
        const named = textMode === 'name' || textMode === 'value_and_name' || (textMode === 'auto' && items.length > 1);
        const graph = graphMode === 'area' && item.spark.length > 1 && h > 60;
        const graphHeight = graph ? Math.min(h * 0.42, 60) : 0;
        const size = fit(item.value, w - 16, (h - graphHeight - (named ? 18 : 0)) * 0.8);
        return (
          <View key={i} style={[styles.stat, { width: w, height: h, backgroundColor: filled ? item.color : undefined }]} accessibilityLabel={`${item.title}: ${item.value}`}>
            <View style={styles.statText}>
              {named && <Text variant="small" numberOfLines={1} style={{ color: filled ? ink : theme.textMuted }}>{item.title}</Text>}
              {textMode !== 'name' && <Text numberOfLines={1} style={{ color: ink as string, fontSize: size, lineHeight: size * 1.15, fontWeight: '600' }}>{item.value}</Text>}
            </View>
            {graph && <Sparkline values={item.spark} color={filled ? (ink as string) : item.color} width={w} height={graphHeight} />}
          </View>
        );
      })}
    </View>
  );
}

const arc = (cx: number, cy: number, r: number, start: number, end: number) => {
  const p = (a: number) => `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(start)}A${r},${r} 0 ${end - start > Math.PI ? 1 : 0} 1 ${p(end)}`;
};

export function Gauge({ frames, panel, width, height }: Props) {
  const theme = useTheme();
  const items = summarize(frames, panel).slice(0, 8);
  const columns = Math.max(1, Math.min(items.length, Math.round(Math.sqrt((items.length * width) / Math.max(height, 1)))));
  const w = width / columns;
  const h = height / Math.ceil(items.length / columns);
  const [start, sweep] = [Math.PI * 0.85, Math.PI * 1.3];

  return (
    <View style={{ width, height, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
      {items.map((item, i) => {
        const label = items.length > 1 ? 18 : 0;
        const stroke = Math.max(8, Math.min(w, h) * 0.11);
        const r = Math.max(10, Math.min((w - stroke) / 2 - 4, (h - label - stroke) / 1.55));
        const [cx, cy] = [w / 2, r + stroke / 2 + Math.max(0, (h - label - r * 1.5 - stroke) / 2)];
        const { min, max } = item.field.config.max == null && item.field.config.unit === 'percent' ? { min: 0, max: 100 } : item.field.config.max == null && item.field.config.unit === 'percentunit' ? { min: 0, max: 1 } : item;
        const ratio = item.numeric === null ? 0 : Math.min(1, Math.max(0, (item.numeric - min) / (max - min)));
        const size = fit(item.value, r * 1.35, r * 0.62, 34);
        return (
          <View key={i} style={{ width: w, height: h }} accessibilityLabel={`${item.title}: ${item.value}`}>
            <Svg width={w} height={h - label}>
              <Path d={arc(cx, cy, r, start, start + sweep)} stroke={theme.chart.track} strokeWidth={stroke} strokeLinecap="round" fill="none" />
              {ratio > 0.005 && <Path d={arc(cx, cy, r, start, start + sweep * ratio)} stroke={item.color} strokeWidth={stroke} strokeLinecap="round" fill="none" />}
            </Svg>
            <Text numberOfLines={1} style={{ position: 'absolute', left: 0, right: 0, top: cy - size * 0.6, textAlign: 'center', fontSize: size, lineHeight: size * 1.2, fontWeight: '600' }}>{item.value}</Text>
            {label > 0 && <Text variant="small" muted numberOfLines={1} style={{ textAlign: 'center' }}>{item.title}</Text>}
          </View>
        );
      })}
    </View>
  );
}

export function BarGauge({ frames, panel, width, height }: Props) {
  const theme = useTheme();
  const items = summarize(frames, panel);
  const row = Math.max(34, Math.min(52, height / Math.max(items.length, 1)));
  const low = Math.min(...items.map((i) => i.min));
  const high = Math.max(...items.map((i) => i.max));
  return (
    <ScrollView style={{ width, height }} scrollEnabled={row * items.length > height + 1} nestedScrollEnabled>
      {items.map((item, i) => {
        const ratio = item.numeric === null ? 0 : Math.min(1, Math.max(0, (item.numeric - low) / (high - low || 1)));
        return (
          <View key={i} style={{ height: row, justifyContent: 'center', gap: 4 }} accessibilityLabel={`${item.title}: ${item.value}`}>
            <View style={styles.between}>
              <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>{item.title}</Text>
              <Text variant="label" style={styles.number}>{item.value}</Text>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.chart.track, overflow: 'hidden' }}>
              <View style={{ width: `${ratio * 100}%`, height: 8, borderRadius: 4, backgroundColor: item.color }} />
            </View>
          </View>
        );
      })}
    </ScrollView>
  );
}

export function Pie({ frames, panel, width, height }: Props) {
  const theme = useTheme();
  const all = summarize(frames, panel).filter((i): i is SummaryItem & { numeric: number } => i.numeric !== null && i.numeric > 0);
  // Slices are told apart by color, so each keeps its own even when the panel colors by threshold.
  const colored = all.map((item, i) => ({ ...item, color: item.field.config.color?.mode === 'fixed' ? resolveColor(item.field.config.color.fixedColor) : CLASSIC_PALETTE[i % CLASSIC_PALETTE.length] }));
  const total = colored.reduce((sum, i) => sum + i.numeric, 0);
  if (total === 0) return <View style={[styles.centered, { width, height }]}><Text muted>No data</Text></View>;

  const beside = width > height * 1.25;
  const size = Math.max(40, beside ? Math.min(height, width * 0.45) : Math.min(width, height * 0.58));
  const r = size / 2;
  const inner = panel.options?.pieType === 'donut' ? r * 0.62 : 0;
  const starts = colored.map((_, i) => colored.slice(0, i).reduce((sum, item) => sum + item.numeric, 0));
  const slices = colored.map((item, i) => {
    const a = -Math.PI / 2 + (starts[i] / total) * Math.PI * 2;
    const b = a + (item.numeric / total) * Math.PI * 2;
    const p = (radius: number, angle: number) => `${(r + radius * Math.cos(angle)).toFixed(2)},${(r + radius * Math.sin(angle)).toFixed(2)}`;
    const large = b - a > Math.PI ? 1 : 0;
    const d = inner
      ? `M${p(r, a)}A${r},${r} 0 ${large} 1 ${p(r, b)}L${p(inner, b)}A${inner},${inner} 0 ${large} 0 ${p(inner, a)}Z`
      : `M${r},${r}L${p(r, a)}A${r},${r} 0 ${large} 1 ${p(r, b)}Z`;
    return <Path key={i} d={d} fill={item.color} stroke={theme.chart.surface} strokeWidth={2} />;
  });
  return (
    <View style={{ width, height, flexDirection: beside ? 'row' : 'column', alignItems: 'center', gap: 12 }}>
      <Svg width={size} height={size}>
        {colored.length === 1 ? <Circle cx={r} cy={r} r={(r + inner) / 2} stroke={colored[0].color} strokeWidth={r - inner} fill="none" /> : slices}
      </Svg>
      <ScrollView style={{ flex: 1, alignSelf: 'stretch' }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 4 }} nestedScrollEnabled>
        {colored.map((item, i) => (
          <View key={i} style={styles.between}>
            <View style={[styles.dot, { backgroundColor: item.color }]} />
            <Text variant="small" numberOfLines={1} style={{ flex: 1 }}>{item.title}</Text>
            <Text variant="small" muted style={styles.number}>{Math.round((item.numeric / total) * 100)}%</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: { borderRadius: 10, overflow: 'hidden', justifyContent: 'flex-end' },
  statText: { flex: 1, justifyContent: 'center', paddingHorizontal: 8 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  number: { fontVariant: ['tabular-nums'] },
  dot: { width: 8, height: 8, borderRadius: 4 },
  centered: { alignItems: 'center', justifyContent: 'center' },
});
