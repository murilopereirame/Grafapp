import { Fragment, type ReactNode, useMemo, useState } from 'react';
import { FlatList, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { CLASSIC_PALETTE, contrastText } from '@/grafana/colors';
import { display, displayName, displayText, seriesColor } from '@/grafana/fields';
import { desktop } from '@/grafana/http';
import { formatAxisTime, formatClock } from '@/grafana/time';
import type { Field, Frame, Panel } from '@/grafana/types';
import { joinFormatted } from '@/grafana/units';
import { Text } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

import { niceScale, timeTicks } from './scale';

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' });

export function Table({ frames, width, height }: { frames: Frame[]; width: number; height: number }) {
  const theme = useTheme();
  const [selected, setSelected] = useState(0);
  const [sort, setSort] = useState<{ column: number; desc: boolean } | null>(null);
  const frame = frames[Math.min(selected, frames.length - 1)];

  const fields = useMemo(() => (frame?.fields ?? []).filter((f) => !f.config.custom?.hidden && !f.config.custom?.hideFrom?.viz), [frame]);
  const rows = useMemo(() => {
    const order = Array.from({ length: frame?.length ?? 0 }, (_, i) => i);
    const field = sort ? fields[sort.column] : undefined;
    if (!field || !sort) return order;
    return order.sort((a, b) => {
      const [l, r] = [field.values[a], field.values[b]];
      const result = typeof l === 'number' && typeof r === 'number' ? l - r : String(l ?? '').localeCompare(String(r ?? ''));
      return sort.desc ? -result : result;
    });
  }, [frame, fields, sort]);

  const widths = useMemo(() => {
    const natural = fields.map((f) => {
      if (f.config.custom?.width) return Number(f.config.custom.width);
      const longest = Math.max(displayName(f, frame, frames).length + 2, ...f.values.slice(0, 30).map((v) => displayText(v, f).length));
      return Math.min(280, Math.max(72, longest * 7.4 + 24));
    });
    const total = natural.reduce((a, b) => a + b, 0);
    return total < width ? natural.map((w) => (w * width) / total) : natural;
  }, [fields, frame, frames, width]);

  if (!frame || fields.length === 0) return <View style={[styles.centered, { width, height }]}><Text muted>No data</Text></View>;
  const align = (f: Field) => (f.type === 'number' ? 'right' : 'left');
  const tabs = frames.length > 1;
  return (
    <View style={{ width, height }}>
      {tabs && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, height: 28 }} contentContainerStyle={{ gap: 14 }}>
          {frames.slice(0, 30).map((f, i) => (
            <Text key={i} variant="label" muted={i !== selected} onPress={() => setSelected(i)} accessibilityRole="tab">{f.name ?? f.refId ?? `Table ${i + 1}`}</Text>
          ))}
        </ScrollView>
      )}
      <ScrollView horizontal nestedScrollEnabled style={{ flex: 1 }}>
        <View>
          <View style={[styles.tableRow, { borderBottomColor: theme.border }]}>
            {fields.map((f, i) => (
              <Text key={i} variant="label" muted numberOfLines={1} accessibilityRole="button" accessibilityHint="Sorts by this column"
                onPress={() => setSort({ column: i, desc: sort?.column === i ? !sort.desc : f.type === 'number' })}
                style={[styles.cell, { width: widths[i], textAlign: align(f) }]}>
                {displayName(f, frame, frames)}{sort?.column === i ? (sort.desc ? ' ↓' : ' ↑') : ''}
              </Text>
            ))}
          </View>
          <FlatList
            data={rows}
            keyExtractor={String}
            nestedScrollEnabled
            initialNumToRender={20}
            getItemLayout={(_, index) => ({ length: 34, offset: 34 * index, index })}
            renderItem={({ item: row }) => (
              <View style={[styles.tableRow, { borderBottomColor: theme.border }]}>
                {fields.map((f, i) => {
                  const value = display(f.values[row], f);
                  const mode: string | undefined = f.config.custom?.cellOptions?.type ?? f.config.custom?.displayMode;
                  const filled = mode === 'color-background' || mode === 'color-background-solid';
                  return (
                    <View key={i} style={{ width: widths[i], height: 33, justifyContent: 'center', backgroundColor: filled ? value.color : undefined }}>
                      <Text variant="label" numberOfLines={1} style={[styles.cell, styles.number, { textAlign: align(f), fontWeight: '400' }, filled && { color: contrastText(value.color) }, mode === 'color-text' && { color: value.color }]}>
                        {f.values[row] == null && !f.config.noValue ? '' : joinFormatted(value)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          />
        </View>
      </ScrollView>
    </View>
  );
}

export function BarChart({ frames, panel, width, height }: { frames: Frame[]; panel: Panel; width: number; height: number }) {
  const theme = useTheme();
  const [hover, setHover] = useState<number | null>(null);
  const frame = frames[0];
  const wanted: string | undefined = panel.options?.xField;
  const category = frame?.fields.find((f) => wanted && displayName(f, frame, frames) === wanted) ?? frame?.fields.find((f) => f.type === 'string') ?? frame?.fields.find((f) => f.type === 'time');
  const bars = frame?.fields.filter((f) => f.type === 'number' && f !== category) ?? [];
  if (!frame || !category || bars.length === 0) return <View style={[styles.centered, { width, height }]}><Text muted>No data</Text></View>;

  const stacked = panel.options?.stacking && panel.options.stacking !== 'none';
  const count = Math.min(frame.length, Math.max(1, Math.floor(width / 10)));
  const value = (f: Field, i: number) => (typeof f.values[i] === 'number' ? (f.values[i] as number) : 0);
  const totals = Array.from({ length: count }, (_, i) => (stacked ? bars.reduce((s, f) => s + value(f, i), 0) : Math.max(...bars.map((f) => value(f, i)))));
  const lows = Array.from({ length: count }, (_, i) => Math.min(0, ...bars.map((f) => value(f, i))));
  const legend = bars.length > 1 ? 24 : 0;
  const plot = height - legend - 20;
  const scale = niceScale(Math.min(0, ...lows), Math.max(0, ...totals), Math.max(2, Math.round(plot / 48)), bars[0].config.min, bars[0].config.max);
  const labels = scale.ticks.map((t) => displayText(t, { ...bars[0], config: { unit: bars[0].config.unit } }));
  const left = Math.max(...labels.map((l) => l.length)) * 6 + 10;
  const slot = (width - left) / count;
  const y = (v: number) => 6 + (1 - (v - scale.min) / (scale.max - scale.min)) * (plot - 6);
  const inner = Math.max(2, slot * 0.72);
  const barWidth = Math.min(48, stacked ? inner : Math.max(1, inner / bars.length - 2));
  const every = Math.ceil(44 / slot);

  return (
    <View style={{ width, height }}>
      <View style={{ height: plot + 20 }} {...(Platform.OS === 'web' ? ({ onPointerMove: (e: any) => { const i = Math.floor((e.nativeEvent.offsetX - left) / slot); setHover(i >= 0 && i < count ? i : null); }, onPointerLeave: () => setHover(null) } as object) : {})}>
        <Svg width={width} height={plot + 1} pointerEvents="none">
          {scale.ticks.map((t) => <Rect key={t} x={left} y={y(t)} width={width - left} height={1} fill={theme.chart.grid} />)}
          {Array.from({ length: count }, (_, i) => bars.map((f, b) => {
            const v = value(f, i);
            const under = stacked ? bars.slice(0, b).reduce((sum, g) => sum + value(g, i), 0) : 0;
            const [top, bottom] = [y(Math.max(under, under + v)), y(Math.min(under, under + v))];
            const offset = stacked ? (slot - barWidth) / 2 : (slot - (barWidth + 2) * bars.length + 2) / 2 + b * (barWidth + 2);
            return <Rect key={`${i}-${b}`} x={left + i * slot + offset} y={top} width={barWidth} height={Math.max(0, bottom - top)} rx={Math.min(3, barWidth / 3)} fill={seriesColor(f, b)} opacity={hover === null || hover === i ? 1 : 0.5} stroke={stacked ? theme.chart.surface : 'none'} strokeWidth={stacked ? 1 : 0} />;
          }))}
        </Svg>
        {scale.ticks.map((t, i) => <Text key={t} variant="small" muted pointerEvents="none" style={{ position: 'absolute', left: 0, width: left - 6, top: y(t) - 7, fontSize: 10, lineHeight: 14, textAlign: 'right' }}>{labels[i]}</Text>)}
        {Array.from({ length: count }, (_, i) => i % every === 0 && (
          <Text key={i} variant="small" muted numberOfLines={1} pointerEvents="none" style={{ position: 'absolute', top: plot + 4, left: left + i * slot - (slot * (every - 1)) / 2, width: slot * every, fontSize: 10, lineHeight: 14, textAlign: 'center' }}>
            {category.type === 'time' ? formatClock(category.values[i] as number) : displayText(category.values[i], category)}
          </Text>
        ))}
        {hover !== null && (
          <View pointerEvents="none" style={[styles.tooltip, { backgroundColor: theme.card, borderColor: theme.border }, hover > count / 2 ? { right: width - left - hover * slot + 6 } : { left: left + (hover + 1) * slot + 6 }]}>
            <Text variant="small" muted>{displayText(category.values[hover], category)}</Text>
            {bars.map((f, b) => <Text key={b} variant="small">{displayName(f, frame, frames)}: {displayText(f.values[hover], f)}</Text>)}
          </View>
        )}
      </View>
      {legend > 0 && <Keys items={bars.map((f, b) => ({ name: displayName(f, frame, frames), color: seriesColor(f, b) }))} />}
    </View>
  );
}

export function Keys({ items }: { items: { name: string; color: string }[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ height: 24, flexGrow: 0 }} contentContainerStyle={{ alignItems: 'center', gap: 14 }}>
      {items.map((item) => (
        <View key={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: item.color }} />
          <Text variant="small" muted>{item.name}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

export function StateTimeline({ frames, from, to, width, height }: { frames: Frame[]; from: number; to: number; width: number; height: number }) {
  const theme = useTheme();
  const lanes = frames.flatMap((frame) => {
    const time = frame.fields.find((f) => f.type === 'time');
    return time ? frame.fields.filter((f) => f !== time).map((field) => ({ field, name: displayName(field, frame, frames), times: time.values as number[] })) : [];
  });
  if (lanes.length === 0) return <View style={[styles.centered, { width, height }]}><Text muted>No data</Text></View>;

  const palette = new Map<string, string>();
  const nameWidth = Math.min(width * 0.3, Math.max(...lanes.map((l) => l.name.length)) * 7 + 10);
  const lane = Math.max(26, Math.min(48, (height - 44) / lanes.length));
  const plot = width - nameWidth;
  const x = (t: number) => ((Math.max(from, Math.min(to, t)) - from) / (to - from)) * plot;
  const drawn = lanes.map(({ field, name, times }) => {
    const spans: { start: number; end: number; color: string; text: string }[] = [];
    times.forEach((t, i) => {
      const raw = field.values[i];
      if (raw == null) return;
      const shown = display(raw, field);
      const text = joinFormatted(shown);
      const mapped = field.config.mappings?.length || (typeof raw === 'number' && (field.config.thresholds?.steps?.length ?? 0) > 1 && field.config.color?.mode === 'thresholds');
      if (!palette.has(text)) palette.set(text, mapped ? shown.color : CLASSIC_PALETTE[palette.size % CLASSIC_PALETTE.length]);
      const end = times[i + 1] ?? Math.min(to, t + (t - (times[i - 1] ?? t)));
      const last = spans[spans.length - 1];
      if (last && last.text === text && last.end === t) last.end = end;
      else spans.push({ start: t, end, color: palette.get(text)!, text });
    });
    return { name, spans };
  });
  return (
    <View style={{ width, height }}>
      <ScrollView nestedScrollEnabled style={{ flex: 1 }}>
        {drawn.map(({ name, spans }, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', height: lane }}>
            <Text variant="small" numberOfLines={1} style={{ width: nameWidth, paddingRight: 8 }}>{name}</Text>
            <Svg width={plot} height={lane - 6}>
              {spans.map((s, k) => <Rect key={k} x={x(s.start)} width={Math.max(1, x(s.end) - x(s.start) - (x(s.end) - x(s.start) > 6 ? 1 : 0))} height={lane - 6} fill={s.color} rx={2} />)}
            </Svg>
          </View>
        ))}
      </ScrollView>
      <View style={{ height: 18, marginLeft: nameWidth }}>
        {timeTicks(from, to, Math.max(2, Math.floor(plot / 80))).map((t) => (
          <Text key={t} variant="small" style={{ position: 'absolute', left: x(t) - 30, width: 60, textAlign: 'center', fontSize: 10, color: theme.chart.label }}>{formatAxisTime(t, to - from)}</Text>
        ))}
      </View>
      <Keys items={[...palette].slice(0, 12).map(([name, color]) => ({ name, color }))} />
    </View>
  );
}

const LEVELS: [RegExp, string][] = [
  [/\b(emerg(ency)?|fatal|alert|crit(ical)?|panic)\b/i, '#B877D9'], [/\b(err(or)?|eror)\b/i, '#F2495C'], [/\bwarn(ing)?\b/i, '#FF9830'],
  [/\b(info(rmation)?|notice)\b/i, '#73BF69'], [/\b(debug|dbug)\b/i, '#5794F2'],
];

export function Logs({ frames, width, height }: { frames: Frame[]; width: number; height: number }) {
  const lines = useMemo(() => frames.flatMap((frame) => {
    const time = frame.fields.find((f) => f.type === 'time');
    const body = frame.fields.find((f) => /^(body|line|message|content)$/i.test(f.name) && f.type === 'string') ?? frame.fields.find((f) => f.type === 'string');
    const severity = frame.fields.find((f) => /^(severity|level|detected_level)$/i.test(f.name));
    if (!body) return [];
    return body.values.map((text, i) => {
      const level = String(severity?.values[i] ?? /\b(?:level|lvl|severity)["']?[=:]\s*["']?(\w+)/i.exec(String(text))?.[1] ?? '');
      return { time: Number(time?.values[i] ?? 0), text: String(text ?? ''), color: LEVELS.find(([p]) => p.test(level))?.[1] ?? '#8E8E8E' };
    });
  }).sort((a, b) => b.time - a.time), [frames]);
  const theme = useTheme();
  if (lines.length === 0) return <View style={[styles.centered, { width, height }]}><Text muted>No log lines in this time range</Text></View>;
  return (
    <FlatList
      style={{ width, height }}
      data={lines}
      nestedScrollEnabled
      initialNumToRender={12}
      keyExtractor={(_, i) => String(i)}
      renderItem={({ item }) => (
        <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }}>
          <View style={{ width: 3, borderRadius: 2, backgroundColor: item.color }} />
          <Text muted style={{ fontFamily: MONO, fontSize: 11, lineHeight: 16 }}>{item.time ? formatAxisTime(item.time, 60_000) : ''}</Text>
          <Text selectable style={{ flex: 1, fontFamily: MONO, fontSize: 11, lineHeight: 16 }}>{item.text}</Text>
        </View>
      )}
    />
  );
}

export const openLink = (url: string) => {
  if (/^https?:\/\//i.test(url)) void (desktop ? desktop.openExternal(url) : Linking.openURL(url)).catch(() => {});
};

function inline(text: string, accent: any): ReactNode[] {
  const pattern = /\*\*(.+?)\*\*|__(.+?)__|\*([^*\s][^*]*?)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const key = m.index;
    if (m[1] ?? m[2]) nodes.push(<Text key={key} style={{ fontWeight: '700' }}>{m[1] ?? m[2]}</Text>);
    else if (m[3]) nodes.push(<Text key={key} style={{ fontStyle: 'italic' }}>{m[3]}</Text>);
    else if (m[4]) nodes.push(<Text key={key} style={{ fontFamily: MONO, fontSize: 13 }}>{m[4]}</Text>);
    else nodes.push(<Text key={key} style={{ color: accent, textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => openLink(m[6])}>{m[5]}</Text>);
    last = m.index + m[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

const stripHtml = (html: string) => html
  .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
  .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
  .replace(/<li[^>]*>/gi, '\n- ').replace(/<h([1-6])[^>]*>/gi, (_m, n) => `\n${'#'.repeat(Number(n))} `)
  .replace(/<br\s*\/?>|<\/(p|div|h[1-6]|ul|ol|tr)>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** The Markdown that text panels commonly use. HTML panels are reduced to their text. */
export function RichText({ content, mode, width, height }: { content: string; mode?: string; width: number; height: number }) {
  const theme = useTheme();
  const source = mode === 'html' || /<\w+[^>]*>/.test(content) ? stripHtml(content) : content;
  const blocks = source.replace(/\r/g, '').split('\n');
  const fences = blocks.map((line) => /^\s*```/.test(line));
  return (
    <ScrollView style={{ width, height }} nestedScrollEnabled contentContainerStyle={{ gap: 4 }}>
      {blocks.map((line, i): ReactNode => {
        if (fences[i]) return null;
        const fenced = fences.slice(0, i).filter(Boolean).length % 2 === 1;
        if (fenced || mode === 'code') return <Text key={i} style={{ fontFamily: MONO, fontSize: 12 }}>{line}</Text>;
        if (!line.trim()) return <View key={i} style={{ height: 4 }} />;
        const heading = /^(#{1,6})\s+(.*)/.exec(line);
        if (heading) return <Text key={i} style={{ fontSize: 23 - heading[1].length * 2, fontWeight: '700' }}>{inline(heading[2], theme.accent)}</Text>;
        const bullet = /^(\s*)(?:[-*+]|(\d+)\.)\s+(.*)/.exec(line);
        if (bullet) return <Fragment key={i}><View style={{ flexDirection: 'row', paddingLeft: bullet[1].length * 6 }}><Text>{bullet[2] ? `${bullet[2]}. ` : '•  '}</Text><Text style={{ flex: 1 }}>{inline(bullet[3], theme.accent)}</Text></View></Fragment>;
        return <Text key={i}>{inline(line.replace(/^>\s?/, ''), theme.accent)}</Text>;
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tableRow: { flexDirection: 'row', height: 34, alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  cell: { paddingHorizontal: 8 },
  number: { fontVariant: ['tabular-nums'] },
  centered: { alignItems: 'center', justifyContent: 'center' },
  tooltip: { position: 'absolute', top: 4, padding: 8, gap: 2, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, zIndex: 10 },
});
