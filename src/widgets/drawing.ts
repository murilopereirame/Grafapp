import {
  axisLabels, barFields, buildLines, gaugeRatio, logLines, pieSlices, type PlotLine, type Point, scaleFor, segments, stateLanes, stripHtml,
} from '@/charts/plot';
import { niceScale, timeTicks } from '@/charts/scale';
import { contrastText, hexColor, resolveColor } from '@/grafana/colors';
import { display, displayName, displayText, seriesColor } from '@/grafana/fields';
import { timeSeries } from '@/grafana/frames';
import type { PanelData } from '@/grafana/query';
import { downsample, summarize, type SummaryItem } from '@/grafana/summary';
import { formatAxisTime, formatClock } from '@/grafana/time';
import type { Panel } from '@/grafana/types';

/** `#rrggbb`, or a name that the widget turns into its own light or dark color. */
export type Ink = string;

/**
 * One thing to draw. Positions and sizes run from 0 to 1 across the area inside the drawing's insets.
 * Text sizes, line widths, and offsets are in points, so they look the same in every widget size.
 */
export type Mark =
  | { op: 'line'; points: number[]; color: Ink; width: number; dash?: number[] }
  | { op: 'area'; points: number[]; color: Ink; alpha: number }
  | { op: 'rect'; x: number; y: number; w: number; h: number; color: Ink; alpha?: number; radius?: number }
  /** Text in the same group is left out where it would touch the one before. */
  | { op: 'text'; x: number; y: number; text: string; color: Ink; size: number; align: -1 | 0 | 1; dx?: number; dy?: number; max?: number; group?: string }
  /** Text as large as the box allows. */
  | { op: 'value'; x: number; y: number; w: number; h: number; text: string; color: Ink; size: number }
  /** Part of a ring, clockwise from three o'clock. `thickness` is a share of the radius, and `low` how far it reaches below its center. */
  | { op: 'arc'; x: number; y: number; w: number; h: number; from: number; to: number; color: Ink; thickness: number; low: number; round?: boolean; text?: string }
  | { op: 'legend'; items: { text: string; color: Ink }[] }
  /** Rows from `y` down, as many as fit. `row` is the least height of one, in points. */
  | { op: 'list'; y?: number; row: number; items: ListItem[] };

export interface ListItem {
  text: string;
  value?: string;
  /** A dot before the text. */
  color?: Ink;
  /** A bar under the text, from 0 to 1. */
  bar?: number;
  strong?: boolean;
}

export interface Drawing {
  /** Left, top, right, bottom, in points. */
  inset: [number, number, number, number];
  marks: Mark[];
}

const SERIES = 8;
const POINTS = 90;
const LEGEND = 16;

const round = (n: number) => Math.round(n * 1000) / 1000;
const message = (text: string): Drawing => ({ inset: [0, 0, 0, 0], marks: [{ op: 'text', x: 0.5, y: 0.5, text, color: 'label', size: 12, align: 0, max: 1 }] });

/** Leaves out points that don't change the shape, keeping the peaks. */
function thin(points: Point[], count: number): number[] {
  const kept: Point[] = [];
  if (points.length <= count) kept.push(...points);
  else {
    const half = Math.floor(count / 2);
    for (let i = 0; i < half; i++) {
      const slice = points.slice(Math.floor((i * points.length) / half), Math.floor(((i + 1) * points.length) / half));
      const low = slice.reduce((a, b) => (b[1] < a[1] ? b : a));
      const high = slice.reduce((a, b) => (b[1] > a[1] ? b : a));
      kept.push(...(low === high ? [low] : low[0] < high[0] ? [low, high] : [high, low]));
    }
  }
  return kept.flatMap(([x, y]) => [round(x), round(y)]);
}

function stepped(points: Point[], interpolation?: string): Point[] {
  if (interpolation !== 'stepAfter' && interpolation !== 'stepBefore') return points;
  return points.flatMap((p, i): Point[] => {
    const before = points[i - 1];
    return before ? [interpolation === 'stepAfter' ? [p[0], before[1]] : [before[0], p[1]], p] : [p];
  });
}

const timeAxis = (from: number, to: number): Mark[] => timeTicks(from, to, 4).flatMap((t): Mark[] => {
  const x = (t - from) / (to - from);
  return x < 0.04 || x > 0.96 ? [] : [{ op: 'text', x: round(x), y: 1, text: formatAxisTime(t, to - from), color: 'label', size: 9, align: 0, dy: 9, group: 'x' }];
});

const labelWidth = (labels: string[]) => Math.ceil(Math.max(0, ...labels.map((l) => l.length)) * 5.2);

function drawTimeSeries({ frames, from, to }: PanelData, panel: Panel): Drawing {
  const lines = buildLines(timeSeries(frames).slice(0, SERIES), frames);
  const defaults = panel.fieldConfig?.defaults;
  const thresholdStyle: string = defaults?.custom?.thresholdsStyle?.mode ?? 'off';
  const thresholds = thresholdStyle === 'off' || defaults?.thresholds?.mode === 'percentage' ? [] : (defaults?.thresholds?.steps ?? []).filter((s) => s.value != null);
  const scales = [0, 1].map((axis) => scaleFor(lines.filter((l) => l.axis === axis), 3, thresholds.map((t) => t.value!)));
  const labels = [0, 1].map((axis) => axisLabels(lines, scales[axis], axis));
  const x = (t: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
  const yFor = (axis: number) => {
    const s = scales[axis] ?? { min: 0, max: 1 };
    return (v: number) => 1 - (Math.min(Math.max(v, s.min), s.max) - s.min) / (s.max - s.min);
  };

  const marks: Mark[] = [];
  for (const axis of [0, 1]) {
    scales[axis]?.ticks.forEach((tick, i) => {
      const y = round(yFor(axis)(tick));
      if (axis === 0 || !scales[0]) marks.push({ op: 'line', points: [0, y, 1, y], color: 'grid', width: 1 });
      marks.push({ op: 'text', x: axis, y, text: labels[axis][i], color: 'label', size: 9, align: axis === 0 ? 1 : -1, dx: axis === 0 ? -5 : 5, group: axis === 0 ? 'left' : 'right' });
    });
  }
  marks.push(...timeAxis(from, to));
  for (const line of lines) marks.push(...drawLine(line, x, yFor(line.axis), from, to));
  for (const t of thresholds) {
    const s = scales[0];
    if (!s || thresholdStyle === 'area' || t.value! < s.min || t.value! > s.max) continue;
    const y = round(yFor(0)(t.value!));
    marks.push({ op: 'line', points: [0, y, 1, y], color: hexColor(resolveColor(t.color)), width: 1, dash: /dashed/.test(thresholdStyle) ? [6, 4] : undefined });
  }
  const legend = panel.options?.legend?.showLegend !== false && lines.length > 1;
  if (legend) marks.push({ op: 'legend', items: lines.map((l) => ({ text: l.name, color: hexColor(l.color) })) });
  const gutter = (axis: number) => (labels[axis].length > 0 ? labelWidth(labels[axis]) + 6 : 2);
  return { inset: [gutter(0), 6, gutter(1), 16 + (legend ? LEGEND : 0)], marks };
}

function drawLine(line: PlotLine, x: (t: number) => number, y: (v: number) => number, from: number, to: number): Mark[] {
  const custom = line.field.config.custom ?? {};
  const color = hexColor(line.color);
  const style: string = custom.drawStyle ?? 'line';
  if (style === 'bars') {
    const steps = line.times.slice(1).map((t, i) => t - line.times[i]).filter((s) => s > 0);
    const width = Math.max(0.004, ((steps.length > 0 ? Math.min(...steps) : (to - from) / 10) / (to - from)) * (custom.barWidthFactor ?? 0.6));
    return line.values.slice(-POINTS * 2).flatMap((v, i): Mark[] => {
      const at = Math.max(0, line.values.length - POINTS * 2) + i;
      if (v == null) return [];
      const [a, b] = [y(v), y(line.base?.[at] ?? 0)];
      return [{ op: 'rect', x: round(x(line.times[at]) - width / 2), y: round(Math.min(a, b)), w: round(width), h: round(Math.abs(b - a)), color, alpha: Math.max(0.6, (custom.fillOpacity ?? 80) / 100) }];
    });
  }
  const parts = segments(line, x, y);
  const total = parts.reduce((n, p) => n + p.top.length, 0);
  const fill = (custom.fillOpacity ?? 0) / 100;
  const dash = custom.lineStyle?.fill && custom.lineStyle.fill !== 'solid' ? (custom.lineStyle.dash ?? [8, 6]) : undefined;
  return parts.flatMap(({ top, bottom }): Mark[] => {
    if (style === 'points' || top.length === 1) return top.slice(-POINTS).map(([px, py]) => ({ op: 'line', points: [round(px), round(py), round(px), round(py)], color, width: 4 }));
    // Each part gets its share of the points, so that gaps don't multiply them.
    const count = Math.max(4, Math.round((POINTS * top.length) / total));
    const points = thin(stepped(top, custom.lineInterpolation), count);
    const base: number[] = line.base ? thin([...bottom].reverse(), count) : [points[points.length - 2], round(bottom[0][1]), points[0], round(bottom[0][1])];
    const stroke: Mark = { op: 'line', points, color, width: Math.min(3, Math.max(custom.lineWidth ?? 2, 1.5)), dash };
    return fill > 0 ? [{ op: 'area', points: [...points, ...base], color, alpha: fill }, stroke] : [stroke];
  });
}

/** A trend that fills a box, with nothing but its shape to read. */
function trend(values: number[], color: Ink, box: { x: number; y: number; w: number; h: number }): Mark[] {
  const kept = downsample(values, 60);
  if (kept.length < 2) return [];
  const min = Math.min(...kept);
  const span = Math.max(...kept) - min;
  const points = kept.flatMap((v, i) => [round(box.x + (i / (kept.length - 1)) * box.w), round(box.y + (span ? 0.04 + 0.92 * (1 - (v - min) / span) : 0.5) * box.h)]);
  const bottom = round(box.y + box.h);
  return [
    { op: 'area', points: [...points, points[points.length - 2], bottom, points[0], bottom], color, alpha: 0.14 },
    { op: 'line', points, color, width: 2 },
  ];
}

/** One large number with its trend underneath. */
export function drawValue(item: SummaryItem, panel?: Panel, caption?: string): Drawing {
  const { colorMode = 'value', graphMode = 'area' } = panel?.options ?? {};
  const color = hexColor(item.color);
  const filled = /^background/.test(colorMode);
  const graph = graphMode === 'area' && item.spark.length > 1;
  const ink = filled ? hexColor(contrastText(item.color)) : colorMode === 'none' || caption ? 'text' : color;
  const top = graph ? 0.5 : 1;
  return {
    inset: [0, 0, 0, 0],
    marks: [
      ...(filled ? [{ op: 'rect', x: 0, y: 0, w: 1, h: 1, color, radius: 8 } as const] : []),
      { op: 'value', x: filled ? 0.05 : 0, y: 0, w: filled ? 0.9 : 1, h: caption ? top - 0.18 : top, text: item.value, color: ink, size: 44 },
      ...(caption ? [{ op: 'text', x: 0, y: round(top - 0.09), text: caption, color: 'label', size: 10, align: -1, max: 1 } as const] : []),
      ...(graph ? trend(item.spark, filled ? ink : color, { x: 0, y: top, w: 1, h: 1 - top }) : []),
    ],
  };
}

function drawStat(items: SummaryItem[], panel: Panel): Drawing {
  if (items.length === 1) return drawValue(items[0], panel);
  return { inset: [0, 0, 0, 0], marks: [{ op: 'list', row: 20, items: items.slice(0, 12).map((i) => ({ text: i.title, value: i.value, color: hexColor(i.color), strong: true })) }] };
}

function drawGauge(items: SummaryItem[]): Drawing {
  const shown = items.slice(0, 4);
  const [start, sweep] = [Math.PI * 0.85, Math.PI * 1.3];
  const w = 1 / shown.length;
  const named = shown.length > 1;
  return {
    inset: [0, 2, 0, named ? 16 : 2],
    marks: shown.flatMap((item, i): Mark[] => {
      const ring = { op: 'arc', x: round(i * w + 0.03 * w), y: 0, w: round(w * 0.94), h: 1, thickness: 0.2, low: 0.55, round: true, from: round(start) } as const;
      const ratio = gaugeRatio(item);
      return [
        { ...ring, to: round(start + sweep), color: 'track', text: item.value },
        ...(ratio > 0.005 ? [{ ...ring, to: round(start + sweep * ratio), color: hexColor(item.color) }] : []),
        ...(named ? [{ op: 'text', x: round((i + 0.5) * w), y: 1, text: item.title, color: 'label', size: 10, align: 0, dy: 9, max: round(w * 0.95) } as const] : []),
      ];
    }),
  };
}

function drawBarGauge(items: SummaryItem[]): Drawing {
  const low = Math.min(...items.map((i) => i.min));
  const high = Math.max(...items.map((i) => i.max));
  return {
    inset: [0, 0, 0, 0],
    marks: [{ op: 'list', row: 28, items: items.slice(0, 12).map((i) => ({
      text: i.title, value: i.value, color: hexColor(i.color), bar: i.numeric === null ? 0 : round(Math.min(1, Math.max(0, (i.numeric - low) / (high - low || 1)))),
    })) }],
  };
}

function drawPie({ frames }: PanelData, panel: Panel): Drawing {
  const slices = pieSlices(frames, panel);
  const total = slices.reduce((sum, s) => sum + s.numeric, 0);
  if (total === 0) return message('No data');
  let angle = -Math.PI / 2;
  const marks = slices.slice(0, 24).map((s): Mark => {
    const from = angle;
    angle += (s.numeric / total) * Math.PI * 2;
    return { op: 'arc', x: 0, y: 0, w: 1, h: 1, from: round(from), to: round(angle), color: hexColor(s.color), thickness: panel.options?.pieType === 'donut' ? 0.38 : 1, low: 1 };
  });
  return { inset: [0, 0, 0, LEGEND + 4], marks: [...marks, { op: 'legend', items: slices.slice(0, 6).map((s) => ({ text: `${s.title} ${Math.round((s.numeric / total) * 100)}%`, color: hexColor(s.color) })) }] };
}

function drawBarChart({ frames }: PanelData, panel: Panel): Drawing {
  const { category, bars } = barFields(frames, panel);
  if (!category || bars.length === 0) return message('No data');
  const [frame] = frames;
  const stacked = panel.options?.stacking && panel.options.stacking !== 'none';
  const count = Math.min(frame.length, 24);
  const value = (b: number, i: number) => (typeof bars[b].values[i] === 'number' ? (bars[b].values[i] as number) : 0);
  const rows = Array.from({ length: count }, (_, i) => bars.map((_b, b) => value(b, i)));
  const tops = rows.map((r) => (stacked ? r.reduce((a, b) => a + b, 0) : Math.max(...r)));
  const scale = niceScale(Math.min(0, ...rows.flat()), Math.max(0, ...tops), 3, bars[0].config.min, bars[0].config.max);
  const labels = scale.ticks.map((t) => displayText(t, { ...bars[0], config: { unit: bars[0].config.unit } }));
  const y = (v: number) => 1 - (v - scale.min) / (scale.max - scale.min);
  const slot = 1 / count;
  const width = (slot * 0.72) / (stacked ? 1 : bars.length);
  const legend = bars.length > 1;
  return {
    inset: [labelWidth(labels) + 6, 6, 0, 16 + (legend ? LEGEND : 0)],
    marks: [
      ...scale.ticks.flatMap((t, i): Mark[] => [
        { op: 'line', points: [0, round(y(t)), 1, round(y(t))], color: 'grid', width: 1 },
        { op: 'text', x: 0, y: round(y(t)), text: labels[i], color: 'label', size: 9, align: 1, dx: -5, group: 'left' },
      ]),
      ...rows.flatMap((row, i) => row.map((v, b): Mark => {
        const under = stacked ? row.slice(0, b).reduce((sum, n) => sum + n, 0) : 0;
        const [top, bottom] = [y(Math.max(under, under + v)), y(Math.min(under, under + v))];
        return { op: 'rect', x: round(i * slot + slot * 0.14 + (stacked ? 0 : b * width)), y: round(top), w: round(width * (stacked || bars.length === 1 ? 1 : 0.9)), h: round(bottom - top), color: hexColor(seriesColor(bars[b], b)), radius: 2 };
      })),
      ...rows.map((_, i): Mark => ({
        op: 'text', x: round((i + 0.5) * slot), y: 1, text: category.type === 'time' ? formatClock(category.values[i] as number) : displayText(category.values[i], category),
        color: 'label', size: 9, align: 0, dy: 9, max: round(Math.max(slot, 0.2)), group: 'x',
      })),
      ...(legend ? [{ op: 'legend', items: bars.map((f, b) => ({ text: displayName(f, frame, frames), color: hexColor(seriesColor(f, b)) })) } as const] : []),
    ],
  };
}

function drawStates({ frames, from, to }: PanelData): Drawing {
  const all = stateLanes(frames, from, to);
  const lanes = all.lanes.slice(0, 6);
  if (lanes.length === 0) return message('No data');
  const h = 1 / lanes.length;
  const x = (t: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
  const names = Math.min(56, labelWidth(lanes.map((l) => l.name)) + 8);
  return {
    inset: [names, 0, 0, 16 + LEGEND],
    marks: [
      ...lanes.flatMap(({ name, spans }, i): Mark[] => [
        // Short of the whole gutter, so that a long name is cut off before the first span.
        { op: 'text', x: 0, y: round((i + 0.5) * h), text: name.length * 5.2 > names ? `${name.slice(0, Math.floor(names / 5.2) - 2)}…` : name, color: 'label', size: 9, align: 1, dx: -5 },
        ...spans.slice(-60).map((s): Mark => ({ op: 'rect', x: round(x(s.start)), y: round((i + 0.1) * h), w: round(Math.max(0.004, x(s.end) - x(s.start) - 0.003)), h: round(h * 0.8), color: hexColor(s.color), radius: 2 })),
      ]),
      ...timeAxis(from, to),
      { op: 'legend', items: all.states.slice(0, 6).map(([text, color]) => ({ text, color: hexColor(color) })) },
    ],
  };
}

function drawTable({ frames }: PanelData): Drawing {
  const [frame] = frames;
  const fields = frame.fields.filter((f) => !f.config.custom?.hidden && !f.config.custom?.hideFrom?.viz);
  const label = fields.find((f) => f.type === 'string') ?? fields[0];
  const value = fields.find((f) => f.type === 'number' && f !== label) ?? fields.find((f) => f !== label && f.type !== 'time') ?? fields.find((f) => f !== label);
  if (!label) return message('No data');
  const cell = (f: typeof label, i: number) => (f.values[i] == null ? '' : displayText(f.values[i], f));
  const colored = /^color/.test(value?.config.custom?.cellOptions?.type ?? '');
  const items = Array.from({ length: Math.min(frame.length, 12) }, (_, i): ListItem => ({
    text: cell(label, i), value: value && cell(value, i), color: value && colored ? hexColor(display(value.values[i], value).color) : undefined,
  }));
  return { inset: [0, 0, 0, 0], marks: [{ op: 'list', row: 18, items }] };
}

export function drawText(content: string, mode?: string): Drawing {
  const text = mode === 'html' || /<\w+[^>]*>/.test(content) ? stripHtml(content) : content;
  const items = text.split('\n').map((line): ListItem => ({
    strong: /^#{1,6}\s/.test(line),
    text: line.replace(/^#{1,6}\s+/, '').replace(/^\s*[-*+]\s+/, '•  ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, '').trim(),
  })).filter((i) => i.text);
  return { inset: [0, 0, 0, 0], marks: [{ op: 'list', row: 17, items: items.slice(0, 16) }] };
}

export function drawAlerts(value: string, color: string, detail: string, urgent: { name: string; firing: boolean }[]): Drawing {
  const top = urgent.length > 0 ? 0.4 : 0.6;
  return {
    inset: [0, 0, 0, 0],
    marks: [
      { op: 'value', x: 0, y: 0, w: 1, h: top - 0.12, text: value, color: hexColor(color), size: 26 },
      { op: 'text', x: 0, y: top - 0.02, text: detail, color: 'label', size: 11, align: -1, max: 1 },
...(urgent.length > 0 ? [{ op: 'list', y: top + 0.08, row: 17, items: urgent.slice(0, 8).map((r) => ({ text: r.name, color: hexColor(r.firing ? '#F2495C' : '#FF9830') })) } as Mark] : []),
    ],
  };
}

/** Draws a panel's data the way the app's own charts do, for places that can't run them. */
export function drawPanel(panel: Panel, data: PanelData): Drawing {
  const { frames } = data;
  if (frames.length === 0 || frames.every((f) => f.length === 0)) return message(data.errors[0] ?? 'No data');
  const items = () => summarize(frames, panel);
  switch (panel.type) {
    case 'timeseries':
    case 'graph':
    case 'trend':
      return timeSeries(frames).length > 0 ? drawTimeSeries(data, panel) : drawTable(data);
    case 'stat':
    case 'singlestat':
      return drawStat(items(), panel);
    case 'gauge':
      return drawGauge(items());
    case 'bargauge':
      return drawBarGauge(items());
    case 'piechart':
    case 'grafana-piechart-panel':
      return drawPie(data, panel);
    case 'barchart':
      return drawBarChart(data, panel);
    case 'state-timeline':
    case 'status-history':
      return drawStates(data);
    case 'logs':
      return { inset: [0, 0, 0, 0], marks: [{ op: 'list', row: 16, items: logLines(frames).slice(0, 16).map((l) => ({ text: l.time ? `${formatClock(l.time)}  ${l.text.slice(0, 120)}` : l.text.slice(0, 120), color: hexColor(l.color) })) }] };
    case 'table':
    case 'table-old':
      return drawTable(data);
    default:
      return timeSeries(frames).length > 0 ? drawTimeSeries(data, panel) : drawTable(data);
  }
}
