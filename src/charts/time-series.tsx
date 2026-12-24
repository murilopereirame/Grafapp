import { useMemo, useState } from 'react';
import { type GestureResponderEvent, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { resolveColor } from '@/grafana/colors';
import { displayText } from '@/grafana/fields';
import { timeSeries } from '@/grafana/frames';
import { reduceField, reducerLabel } from '@/grafana/reduce';
import { formatAxisTime, formatDateTime } from '@/grafana/time';
import type { Frame, Panel } from '@/grafana/types';
import { Text } from '@/ui/basics';
import { isWeb, useTheme } from '@/ui/theme';

import { axisLabels, buildLines, type PlotLine, type Point, scaleFor, segments } from './plot';
import { nearestIndex, timeTicks } from './scale';

function tracePath(points: Point[], interpolation?: string): string {
  if (points.length === 0) return '';
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i];
    const [px, py] = points[i - 1];
    if (interpolation === 'stepAfter') d += `H${x.toFixed(1)}V${y.toFixed(1)}`;
    else if (interpolation === 'stepBefore') d += `V${y.toFixed(1)}H${x.toFixed(1)}`;
    else if (interpolation === 'smooth') d += `C${((px + x) / 2).toFixed(1)},${py.toFixed(1)} ${((px + x) / 2).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    else d += `L${x.toFixed(1)},${y.toFixed(1)}`;
  }
  return d;
}

/** Browsers draw SVG text in a serif font unless told otherwise. */
const LABEL_FONT = isWeb ? 'system-ui, sans-serif' : undefined;

export interface TimeSeriesProps {
  frames: Frame[];
  panel: Panel;
  from: number;
  to: number;
  width: number;
  height: number;
  /** Lets touch drag a crosshair. Off inside scrolling dashboards, where a drag should scroll. */
  touch?: boolean;
  /** Shows a table of statistics in place of the one-line legend. */
  detailed?: boolean;
}

export function TimeSeries({ frames, panel, from, to, width, height, touch, detailed }: TimeSeriesProps) {
  const theme = useTheme();
  const [cursor, setCursor] = useState<number | null>(null);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());

  const lines = useMemo(() => buildLines(timeSeries(frames), frames), [frames]);
  const shown = lines.filter((l) => !hidden.has(l.id));
  const showLegend = panel.options?.legend?.showLegend !== false && lines.length > 1;
  const legendHeight = detailed ? Math.min(36 + lines.length * 34, Math.max(120, height * 0.42)) : showLegend && height > 130 ? 24 : 0;
  const plotHeight = height - legendHeight;

  const defaults = panel.fieldConfig?.defaults;
  const thresholdStyle: string = defaults?.custom?.thresholdsStyle?.mode ?? 'off';
  const thresholds = thresholdStyle === 'off' || defaults?.thresholds?.mode === 'percentage' ? [] : (defaults?.thresholds?.steps ?? []).filter((s) => s.value != null);

  const tickCount = Math.max(2, Math.round(plotHeight / 48));
  const scales = [0, 1].map((axis) => scaleFor(shown.filter((l) => l.axis === axis), tickCount, thresholds.map((t) => t.value!)));
  const labels = [0, 1].map((axis) => axisLabels(shown, scales[axis], axis));
  const gutter = (axis: number) => (labels[axis].length === 0 ? 4 : Math.min(width * 0.28, Math.max(...labels[axis].map((l) => l.length)) * 6 + 10));
  const area = { left: gutter(0), right: width - Math.max(gutter(1), 10), top: 8, bottom: plotHeight - 20 };
  const x = (t: number) => area.left + ((t - from) / (to - from)) * (area.right - area.left);
  const yFor = (axis: number) => {
    const s = scales[axis] ?? { min: 0, max: 1 };
    return (v: number) => area.bottom - ((Math.min(Math.max(v, s.min), s.max) - s.min) / (s.max - s.min)) * (area.bottom - area.top);
  };

  const cursorTime = cursor === null ? null : from + ((cursor - area.left) / (area.right - area.left)) * (to - from);
  const readings = cursorTime === null ? [] : shown.flatMap((line) => {
    if (line.times.length === 0) return [];
    const index = nearestIndex(line.times, cursorTime);
    const value = line.values[index];
    return value == null ? [] : [{ line, time: line.times[index], value, raw: line.field.values[index] }];
  });

  const point = (px: number) => setCursor(px >= area.left - 12 && px <= area.right + 12 ? Math.min(area.right, Math.max(area.left, px)) : null);
  const onTouch = (e: GestureResponderEvent) => point(e.nativeEvent.locationX);
  const handlers = Platform.OS === 'web'
    ? ({ onPointerMove: (e: any) => point(e.nativeEvent.offsetX ?? 0), onPointerLeave: () => setCursor(null) } as object)
    : touch
      ? { onStartShouldSetResponder: () => true, onMoveShouldSetResponder: () => true, onResponderTerminationRequest: () => false, onResponderGrant: onTouch, onResponderMove: onTouch }
      : {};

  if (width <= 0 || plotHeight < 30) return null;
  return (
    <View style={{ width, height }}>
      <View {...handlers} style={{ width, height: plotHeight }} accessibilityLabel={`Chart of ${lines.map((l) => l.name).slice(0, 5).join(', ')}`}>
        <Svg width={width} height={plotHeight} pointerEvents="none">
          {[0, 1].map((axis) => scales[axis]?.ticks.map((tick, i) => {
            const y = yFor(axis)(tick);
            return (
              <G key={`${axis}-${i}`}>
                {(axis === 0 || !scales[0]) && <Line x1={area.left} x2={area.right} y1={y} y2={y} stroke={theme.chart.grid} strokeWidth={1} />}
                <SvgText x={axis === 0 ? area.left - 6 : area.right + 6} y={y + 3.5} fontSize={10} fontFamily={LABEL_FONT} fill={theme.chart.label} textAnchor={axis === 0 ? 'end' : 'start'}>{labels[axis][i]}</SvgText>
              </G>
            );
          }))}
          {timeTicks(from, to, Math.max(2, Math.floor((area.right - area.left) / 80))).map((t) => {
            const at = x(t);
            if (at < area.left + 14 || at > area.right - 10) return null;
            return <SvgText key={t} x={at} y={plotHeight - 5} fontSize={10} fontFamily={LABEL_FONT} fill={theme.chart.label} textAnchor="middle">{formatAxisTime(t, to - from)}</SvgText>;
          })}
          {shown.map((line) => <LineShape key={line.id} line={line} x={x} y={yFor(line.axis)} width={area.right - area.left} from={from} to={to} surface={theme.chart.surface} />)}
          {thresholds.map((t, i) => {
            const s = scales[0];
            if (!s || t.value! < s.min || t.value! > s.max) return null;
            const y = yFor(0)(t.value!);
            const color = resolveColor(t.color);
            return (
              <G key={i}>
                {/area/.test(thresholdStyle) && <Rect x={area.left} width={area.right - area.left} y={thresholds[i + 1] ? yFor(0)(thresholds[i + 1].value!) : area.top} height={Math.max(0, y - (thresholds[i + 1] ? yFor(0)(thresholds[i + 1].value!) : area.top))} fill={color} opacity={0.1} />}
                {thresholdStyle !== 'area' && <Line x1={area.left} x2={area.right} y1={y} y2={y} stroke={color} strokeWidth={1} strokeDasharray={/dashed/.test(thresholdStyle) ? '6,4' : undefined} />}
              </G>
            );
          })}
          {cursor !== null && readings.length > 0 && <Line x1={x(readings[0].time)} x2={x(readings[0].time)} y1={area.top} y2={area.bottom} stroke={theme.chart.crosshair} strokeWidth={1} />}
          {readings.slice(0, 12).map(({ line, time, value }) => (
            <Circle key={line.id} cx={x(time)} cy={yFor(line.axis)(value)} r={4} fill={line.color} stroke={theme.chart.surface} strokeWidth={2} />
          ))}
        </Svg>
        {readings.length > 0 && !detailed && <Tooltip readings={readings} x={x(readings[0].time)} width={width} />}
      </View>
      {detailed
        ? <LegendTable lines={lines} hidden={hidden} onToggle={(id) => setHidden(toggle(hidden, id, lines))} readings={readings} height={legendHeight} calcs={panel.options?.legend?.calcs} />
        : legendHeight > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: legendHeight }} contentContainerStyle={styles.legend}>
            {lines.slice(0, 20).map((l) => (
              <View key={l.id} style={styles.legendItem}>
                <View style={[styles.key, { backgroundColor: l.color }]} />
                <Text variant="small" muted numberOfLines={1} style={{ maxWidth: 180 }}>{l.name}</Text>
              </View>
            ))}
            {lines.length > 20 && <Text variant="small" muted>and {lines.length - 20} more</Text>}
          </ScrollView>
        )}
    </View>
  );
}

function toggle(hidden: ReadonlySet<string>, id: string, lines: PlotLine[]): ReadonlySet<string> {
  const next = new Set(hidden);
  if (!next.delete(id)) next.add(id);
  return next.size === lines.length ? new Set() : next;
}

function LineShape({ line, x, y, width, from, to, surface }: { line: PlotLine; x: (t: number) => number; y: (v: number) => number; width: number; from: number; to: number; surface: string }) {
  const custom = line.field.config.custom ?? {};
  const style: string = custom.drawStyle ?? 'line';
  if (style === 'bars') {
    const steps = line.times.slice(1).map((t, i) => t - line.times[i]).filter((s) => s > 0);
    const step = steps.length > 0 ? Math.min(...steps) : (to - from) / 10;
    const slot = (step / (to - from)) * width;
    const bar = Math.max(1, Math.min(slot * (custom.barWidthFactor ?? 0.6), slot > 6 ? slot - 2 : slot));
    const d = line.values.flatMap((v, i) => {
      if (v == null) return [];
      const [a, b] = [y(v), y(line.base?.[i] ?? 0)];
      return [`M${(x(line.times[i]) - bar / 2).toFixed(1)},${Math.min(a, b).toFixed(1)}h${bar.toFixed(1)}v${Math.max(1, Math.abs(b - a)).toFixed(1)}h${(-bar).toFixed(1)}z`];
    }).join('');
    return <Path d={d} fill={line.color} opacity={Math.max(0.6, (custom.fillOpacity ?? 80) / 100)} stroke={line.base ? surface : 'none'} strokeWidth={line.base ? 1 : 0} />;
  }
  const parts = segments(line, x, y);
  const fill = (custom.fillOpacity ?? 0) / 100;
  const dots = style === 'points' || custom.showPoints === 'always';
  const lone = parts.filter((p) => p.top.length === 1).map((p) => p.top[0]);
  return (
    <G>
      {fill > 0 && style === 'line' && parts.map((p, i) => p.top.length > 1 && (
        <Path key={i} fill={line.color} opacity={fill}
          d={`${tracePath(p.top, custom.lineInterpolation)}L${p.bottom[p.bottom.length - 1].map((n) => n.toFixed(1)).join(',')}${tracePath([...p.bottom].reverse()).replace('M', 'L')}Z`} />
      ))}
      {style === 'line' && (
        <Path d={parts.map((p) => tracePath(p.top, custom.lineInterpolation)).join('')} stroke={line.color} strokeWidth={Math.max(custom.lineWidth ?? 2, 1.5)}
          strokeDasharray={custom.lineStyle?.fill && custom.lineStyle.fill !== 'solid' ? (custom.lineStyle.dash ?? [8, 6]).join(',') : undefined} strokeLinejoin="round" strokeLinecap="round" fill="none" />
      )}
      {(dots ? parts.flatMap((p) => p.top) : lone).map(([cx, cy], i) => <Circle key={i} cx={cx} cy={cy} r={Math.max(1.5, (custom.pointSize ?? 5) / 2)} fill={line.color} />)}
    </G>
  );
}

interface Reading {
  line: PlotLine;
  time: number;
  value: number;
  raw: unknown;
}

function Tooltip({ readings, x, width }: { readings: Reading[]; x: number; width: number }) {
  const theme = useTheme();
  const sorted = [...readings].sort((a, b) => b.value - a.value).slice(0, 8);
  return (
    <View pointerEvents="none" style={[styles.tooltip, { backgroundColor: theme.card, borderColor: theme.border }, x > width / 2 ? { right: width - x + 12 } : { left: x + 12 }]}>
      <Text variant="small" muted>{formatDateTime(readings[0].time)}</Text>
      {sorted.map(({ line, raw }) => (
        <View key={line.id} style={styles.legendItem}>
          <View style={[styles.key, { backgroundColor: line.color }]} />
          <Text variant="small" numberOfLines={1} style={{ flexShrink: 1 }}>{line.name}</Text>
          <Text variant="small" style={styles.number}>{displayText(raw, line.field)}</Text>
        </View>
      ))}
    </View>
  );
}

function LegendTable({ lines, hidden, onToggle, readings, height, calcs }: { lines: PlotLine[]; hidden: ReadonlySet<string>; onToggle: (id: string) => void; readings: Reading[]; height: number; calcs?: string[] }) {
  const theme = useTheme();
  const columns = [...new Set([...(calcs?.length ? calcs : ['min', 'max', 'mean'])])].slice(0, 3);
  const at = readings[0]?.time;
  return (
    <View style={{ height, paddingTop: 8 }}>
      <View style={[styles.row, { height: 26 }]}>
        <Text variant="small" muted style={styles.name} numberOfLines={1}>{at ? formatDateTime(at) : 'Series'}</Text>
        <Text variant="small" muted style={styles.cell}>{at ? 'Value' : 'Last'}</Text>
        {columns.map((c) => <Text key={c} variant="small" muted style={styles.cell} numberOfLines={1}>{reducerLabel(c)}</Text>)}
      </View>
      <ScrollView>
        {lines.map((line) => {
          const reading = readings.find((r) => r.line === line);
          return (
            <View key={line.id} style={[styles.row, { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth, opacity: hidden.has(line.id) ? 0.4 : 1 }]}>
              <View style={[styles.key, { backgroundColor: line.color, marginRight: 8 }]} />
              <Text variant="label" numberOfLines={1} style={styles.name} onPress={() => onToggle(line.id)} accessibilityRole="button" accessibilityHint="Shows or hides this series">{line.name}</Text>
              <Text variant="label" style={[styles.cell, styles.number]}>{displayText(reading ? reading.raw : reduceField(line.field, 'lastNotNull'), line.field)}</Text>
              {columns.map((c) => <Text key={c} variant="label" muted style={[styles.cell, styles.number]}>{displayText(reduceField(line.field, c), line.field)}</Text>)}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { alignItems: 'center', gap: 14, paddingHorizontal: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { width: 10, height: 4, borderRadius: 2 },
  tooltip: { position: 'absolute', top: 4, maxWidth: 260, padding: 8, gap: 4, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, zIndex: 10 },
  row: { flexDirection: 'row', alignItems: 'center', height: 34 },
  name: { flex: 1.6, minWidth: 0 },
  cell: { flex: 1, textAlign: 'right' },
  number: { fontVariant: ['tabular-nums'] },
});
