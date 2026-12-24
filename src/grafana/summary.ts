import { display, displayName, fieldRange } from './fields';
import { timeSeries } from './frames';
import { reduceField } from './reduce';
import type { AlertRule, Field, Frame, Panel } from './types';
import { joinFormatted } from './units';

export interface SummaryItem {
  title: string;
  value: string;
  color: string;
  numeric: number | null;
  /** Recent history, oldest first. Empty when the data isn't over time. */
  spark: number[];
  min: number;
  max: number;
  field: Field;
}

const isValue = (f: Field) => f.type !== 'time';

/** Which fields a stat-like panel shows, following its "reduce options". */
function valueFields(frames: Frame[], panel?: Panel): { field: Field; frame: Frame }[] {
  const wanted = panel?.options?.reduceOptions?.fields as string | undefined;
  const all = frames.flatMap((frame) => frame.fields.filter(isValue).map((field) => ({ field, frame })));
  if (wanted) {
    const parts = /^\/(.*)\/([a-z]*)$/s.exec(wanted);
    try {
      const regex = parts ? new RegExp(parts[1], parts[2]) : null;
      const chosen = all.filter(({ field, frame }) => { const n = displayName(field, frame, frames); return regex ? regex.test(n) : n === wanted; });
      if (chosen.length > 0) return chosen;
    } catch {
      // Fall back to numeric fields.
    }
  }
  const numeric = all.filter(({ field }) => field.type === 'number' || field.type === 'boolean');
  return numeric.length > 0 ? numeric : all;
}

/** Boils a panel's data down to one item per series (or per row, when the panel asks for all values). */
export function summarize(frames: Frame[], panel?: Panel, reducer?: string): SummaryItem[] {
  const reduceOptions = panel?.options?.reduceOptions;
  const calc = reducer ?? reduceOptions?.calcs?.[0] ?? 'lastNotNull';
  const items: SummaryItem[] = [];

  for (const { field, frame } of valueFields(frames, panel)) {
    const hasTime = frame.fields.some((f) => f.type === 'time');
    if (reduceOptions?.values && !reducer) {
      const label = frame.fields.find((f) => f.type === 'string' && f !== field);
      field.values.slice(0, reduceOptions.limit ?? 25).forEach((value, row) => {
        const shown = display(value, field, items.length);
        items.push({ title: label ? String(label.values[row] ?? '') : displayName(field, frame, frames), value: joinFormatted(shown), color: shown.color, numeric: shown.numeric, spark: [], ...fieldRange(field), field });
      });
      continue;
    }
    const shown = display(reduceField(field, calc), field, items.length);
    items.push({
      title: displayName(field, frame, frames), value: joinFormatted(shown), color: shown.color, numeric: shown.numeric,
      spark: hasTime ? field.values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v)) : [],
      ...fieldRange(field), field,
    });
  }
  return items;
}

export const seriesNames = (frames: Frame[]): string[] => {
  const series = timeSeries(frames);
  const source = series.length > 0 ? series : frames.flatMap((frame) => frame.fields.filter((f) => f.type === 'number').map((field) => ({ field, frame })));
  return [...new Set(source.map(({ field, frame }) => displayName(field, frame, frames)))];
};

/** Averages neighbouring points until at most `count` are left. */
export function downsample(values: number[], count: number): number[] {
  if (values.length <= count) return values;
  return Array.from({ length: count }, (_, i) => {
    const slice = values.slice(Math.floor((i * values.length) / count), Math.floor(((i + 1) * values.length) / count));
    return slice.reduce((a, b) => a + b, 0) / slice.length;
  });
}

export interface AlertCounts {
  firing: number;
  pending: number;
  problems: number;
  normal: number;
  total: number;
}

export function countAlerts(rules: AlertRule[]): AlertCounts {
  const counts: AlertCounts = { firing: 0, pending: 0, problems: 0, normal: 0, total: rules.length };
  for (const { state } of rules) {
    if (state === 'firing') counts.firing++;
    else if (state === 'pending' || state === 'recovering') counts.pending++;
    else if (state === 'error' || state === 'nodata') counts.problems++;
    else counts.normal++;
  }
  return counts;
}

export function describeAlerts(c: AlertCounts): { value: string; color: string; detail: string } {
  if (c.total === 0) return { value: 'No rules', color: '#8E8E8E', detail: 'No alert rules set up' };
  const rest = [c.pending ? `${c.pending} pending` : '', c.problems ? `${c.problems} with errors` : '', `${c.normal} normal`].filter(Boolean).join(', ');
  if (c.firing > 0) return { value: `${c.firing} firing`, color: '#F2495C', detail: rest };
  if (c.pending + c.problems > 0) return { value: c.pending ? `${c.pending} pending` : `${c.problems} with errors`, color: '#FF9830', detail: `${c.normal} normal` };
  return { value: 'All normal', color: '#73BF69', detail: `${c.total} ${c.total === 1 ? 'rule' : 'rules'}` };
}
