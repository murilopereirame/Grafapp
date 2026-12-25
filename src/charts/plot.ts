import { CLASSIC_PALETTE, resolveColor } from '@/grafana/colors';
import { display, displayName, displayText, seriesColor } from '@/grafana/fields';
import type { Series } from '@/grafana/frames';
import { summarize, type SummaryItem } from '@/grafana/summary';
import type { Field, Frame, Panel } from '@/grafana/types';
import { joinFormatted } from '@/grafana/units';

import { niceScale, type Scale } from './scale';

// What charts show, worked out without drawing anything. The app's charts and the widgets share it.

export interface PlotLine {
  id: string;
  name: string;
  color: string;
  field: Field;
  times: number[];
  /** Plotted values, which differ from the raw ones when stacked. */
  values: (number | null)[];
  base: (number | null)[] | null;
  axis: number;
}

const MAX_SERIES = 100;

export function buildLines(series: Series[], frames: Frame[]): PlotLine[] {
  const units: (string | undefined)[] = [];
  const stacks = new Map<string, Map<number, number>>();
  const percentTotals = new Map<string, Map<number, number>>();
  const visible = series.filter((s) => !s.field.config.custom?.hideFrom?.viz && s.field.config.custom?.axisPlacement !== 'hidden').slice(0, MAX_SERIES);
  const signed = (s: Series, v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? (s.field.config.custom?.transform === 'negative-Y' ? -v : v) : null);

  for (const s of visible) {
    const stacking = s.field.config.custom?.stacking;
    if (stacking?.mode !== 'percent') continue;
    const totals = percentTotals.get(stacking.group ?? 'A') ?? new Map<number, number>();
    s.times.forEach((t, i) => totals.set(t, (totals.get(t) ?? 0) + (signed(s, s.field.values[i]) ?? 0)));
    percentTotals.set(stacking.group ?? 'A', totals);
  }

  return visible.map((s, index) => {
    const { custom, unit } = s.field.config;
    if (!units.includes(unit)) units.push(unit);
    let values = s.times.map((_, i) => signed(s, s.field.values[i]));
    let base: PlotLine['base'] = null;
    const mode = custom?.stacking?.mode;
    if (mode === 'normal' || mode === 'percent') {
      const group = custom?.stacking?.group ?? 'A';
      const stack = stacks.get(group) ?? new Map<number, number>();
      stacks.set(group, stack);
      const totals = mode === 'percent' ? percentTotals.get(group) : undefined;
      base = s.times.map((t) => stack.get(t) ?? 0);
      values = values.map((v, i) => {
        const t = s.times[i];
        const share = totals ? (v ?? 0) / (totals.get(t) || 1) : (v ?? 0);
        const top = (stack.get(t) ?? 0) + share;
        stack.set(t, top);
        return v == null ? null : top;
      });
    }
    return {
      id: `${index}`, name: displayName(s.field, s.frame, frames), color: seriesColor(s.field, index), field: s.field, times: s.times, values, base,
      axis: custom?.axisPlacement === 'right' ? 1 : custom?.axisPlacement === 'left' ? 0 : Math.min(1, units.indexOf(unit)),
    };
  });
}

export function scaleFor(lines: PlotLine[], ticks: number, thresholds: number[]): Scale | null {
  if (lines.length === 0) return null;
  let min = Infinity;
  let max = -Infinity;
  let softMin = Infinity;
  let softMax = -Infinity;
  for (const line of lines) {
    const custom = line.field.config.custom;
    if (custom?.axisSoftMin != null) softMin = Math.min(softMin, custom.axisSoftMin);
    if (custom?.axisSoftMax != null) softMax = Math.max(softMax, custom.axisSoftMax);
    const zero = line.base || custom?.drawStyle === 'bars' || (custom?.fillOpacity ?? 0) > 0;
    for (const v of line.values) {
      if (v == null) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    // Filled shapes only read correctly from a zero baseline.
    if (zero && min > 0) min = 0;
    if (zero && max < 0) max = 0;
  }
  for (const t of thresholds) if (t <= max + (max - min) * 0.5 && t > max) max = t;
  const pick = (key: 'min' | 'max') => lines.map((l) => l.field.config[key]).find((v) => v != null);
  const base = /^(k|m|g|t|p)?bytes$|^bits$|^bin|iBs$|ibits$/.test(lines[0].field.config.unit ?? '') ? 2 : 10;
  const percent = lines[0].field.config.custom?.stacking?.mode === 'percent';
  return niceScale(Math.min(min, softMin), Math.max(max, softMax), ticks, percent ? 0 : pick('min'), percent ? 1 : pick('max'), base);
}

export function axisLabels(lines: PlotLine[], scale: Scale | null, axis: number): string[] {
  const field = lines.find((l) => l.axis === axis)?.field;
  if (!field) return [];
  const percent = field.config.custom?.stacking?.mode === 'percent';
  const plain: Field = { ...field, config: { unit: percent ? 'percentunit' : field.config.unit, decimals: field.config.decimals } };
  return (scale?.ticks ?? []).map((v) => displayText(v, plain));
}

export type Point = [number, number];

/** Runs of points without gaps, so that missing data shows as a break in the line. */
export function segments(line: PlotLine, x: (t: number) => number, y: (v: number) => number): { top: Point[]; bottom: Point[] }[] {
  const span = line.field.config.custom?.spanNulls;
  const result: { top: Point[]; bottom: Point[] }[] = [];
  let current: { top: Point[]; bottom: Point[] } | null = null;
  let lastTime = -Infinity;
  line.values.forEach((v, i) => {
    const t = line.times[i];
    if (v == null) {
      if (span !== true) current = typeof span === 'number' ? current : null;
      return;
    }
    if (typeof span === 'number' && t - lastTime > span) current = null;
    if (!current) result.push((current = { top: [], bottom: [] }));
    current.top.push([x(t), y(v)]);
    current.bottom.push([x(t), y(line.base?.[i] ?? 0)]);
    lastTime = t;
  });
  return result;
}

/** How far round a gauge its value is, from 0 to 1. */
export function gaugeRatio(item: SummaryItem): number {
  const { unit, max: fixedMax } = item.field.config;
  const { min, max } = fixedMax == null && unit === 'percent' ? { min: 0, max: 100 } : fixedMax == null && unit === 'percentunit' ? { min: 0, max: 1 } : item;
  return item.numeric === null ? 0 : Math.min(1, Math.max(0, (item.numeric - min) / (max - min)));
}

export function pieSlices(frames: Frame[], panel: Panel): (SummaryItem & { numeric: number })[] {
  const all = summarize(frames, panel).filter((i): i is SummaryItem & { numeric: number } => i.numeric !== null && i.numeric > 0);
  // Slices are told apart by color, so each keeps its own even when the panel colors by threshold.
  return all.map((item, i) => ({ ...item, color: item.field.config.color?.mode === 'fixed' ? resolveColor(item.field.config.color.fixedColor) : CLASSIC_PALETTE[i % CLASSIC_PALETTE.length] }));
}

export function barFields(frames: Frame[], panel: Panel): { category?: Field; bars: Field[] } {
  const frame = frames[0];
  const wanted: string | undefined = panel.options?.xField;
  const category = frame?.fields.find((f) => wanted && displayName(f, frame, frames) === wanted) ?? frame?.fields.find((f) => f.type === 'string') ?? frame?.fields.find((f) => f.type === 'time');
  return { category, bars: frame?.fields.filter((f) => f.type === 'number' && f !== category) ?? [] };
}

export interface StateLane {
  name: string;
  spans: { start: number; end: number; color: string; text: string }[];
}

/** Turns values over time into spans of the same state, with the color of every state. */
export function stateLanes(frames: Frame[], from: number, to: number): { lanes: StateLane[]; states: [text: string, color: string][] } {
  const palette = new Map<string, string>();
  const lanes = frames.flatMap((frame) => {
    const time = frame.fields.find((f) => f.type === 'time');
    if (!time) return [];
    const times = time.values as number[];
    return frame.fields.filter((f) => f !== time).map((field): StateLane => {
      const spans: StateLane['spans'] = [];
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
        else spans.push({ start: Math.max(from, t), end, color: palette.get(text)!, text });
      });
      return { name: displayName(field, frame, frames), spans };
    });
  });
  return { lanes, states: [...palette] };
}

const LEVELS: [RegExp, string][] = [
  [/\b(emerg(ency)?|fatal|alert|crit(ical)?|panic)\b/i, '#B877D9'], [/\b(err(or)?|eror)\b/i, '#F2495C'], [/\bwarn(ing)?\b/i, '#FF9830'],
  [/\b(info(rmation)?|notice)\b/i, '#73BF69'], [/\b(debug|dbug)\b/i, '#5794F2'],
];

export interface LogLine {
  time: number;
  text: string;
  color: string;
}

/** Log lines with the color of their level, newest first. */
export function logLines(frames: Frame[]): LogLine[] {
  return frames.flatMap((frame) => {
    const time = frame.fields.find((f) => f.type === 'time');
    const body = frame.fields.find((f) => /^(body|line|message|content)$/i.test(f.name) && f.type === 'string') ?? frame.fields.find((f) => f.type === 'string');
    const severity = frame.fields.find((f) => /^(severity|level|detected_level)$/i.test(f.name));
    if (!body) return [];
    return body.values.map((text, i): LogLine => {
      const level = String(severity?.values[i] ?? /\b(?:level|lvl|severity)["']?[=:]\s*["']?(\w+)/i.exec(String(text))?.[1] ?? '');
      return { time: Number(time?.values[i] ?? 0), text: String(text ?? ''), color: LEVELS.find(([p]) => p.test(level))?.[1] ?? '#8E8E8E' };
    });
  }).sort((a, b) => b.time - a.time);
}

export const stripHtml = (html: string) => html
  .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
  .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
  .replace(/<li[^>]*>/gi, '\n- ').replace(/<h([1-6])[^>]*>/gi, (_m, n) => `\n${'#'.repeat(Number(n))} `)
  .replace(/<br\s*\/?>|<\/(p|div|h[1-6]|ul|ol|tr)>/gi, '\n').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
