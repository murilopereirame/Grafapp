import type { TimeRange } from './types';

const UNIT_MS: Record<string, number> = {
  ms: 1,
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
};

/** Parses Grafana durations such as `30s`, `1h30m`, and `7d`. */
export function parseDuration(text: string | null | undefined): number | null {
  if (!text) return null;
  const pattern = /(\d+(?:\.\d+)?)(ms|[smhdwMy])/g;
  let total = 0;
  let matched = '';
  for (const match of text.trim().matchAll(pattern)) {
    const amount = Number(match[1]);
    const unit = match[2];
    total += amount * (unit === 'M' ? 30 * UNIT_MS.d : unit === 'y' ? 365 * UNIT_MS.d : UNIT_MS[unit]);
    matched += match[0];
  }
  return matched !== '' && matched === text.trim() ? total : null;
}

function shift(date: Date, amount: number, unit: string) {
  if (unit === 'M') date.setMonth(date.getMonth() + amount);
  else if (unit === 'y') date.setFullYear(date.getFullYear() + amount);
  else if (unit === 'd') date.setDate(date.getDate() + amount);
  else if (unit === 'w') date.setDate(date.getDate() + amount * 7);
  else date.setTime(date.getTime() + amount * UNIT_MS[unit]);
}

function roundTo(date: Date, unit: string, end: boolean) {
  switch (unit) {
    case 'y':
      date.setMonth(0);
    // falls through
    case 'M':
      date.setDate(1);
    // falls through
    case 'w':
    case 'd':
      if (unit === 'w') date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      date.setHours(0);
    // falls through
    case 'h':
      date.setMinutes(0);
    // falls through
    case 'm':
      date.setSeconds(0);
    // falls through
    case 's':
      date.setMilliseconds(0);
  }
  if (end) {
    shift(date, 1, unit);
    date.setTime(date.getTime() - 1);
  }
}

/** Resolves a Grafana time expression (`now-6h`, `now/d`, epoch ms, ISO date) to epoch ms. */
export function parseTime(text: string, now: number, end = false): number {
  const value = String(text).trim();
  if (/^\d{10,}$/.test(value)) return Number(value);
  if (!value.startsWith('now')) {
    const parsed = Date.parse(value.includes('T') ? value : value.replace(' ', 'T'));
    return Number.isNaN(parsed) ? now : parsed;
  }
  const date = new Date(now);
  for (const [, op, amount, unit] of value.slice(3).matchAll(/([+\-/])(\d*)([smhdwMy])/g)) {
    if (op === '/') roundTo(date, unit, end);
    else shift(date, (op === '-' ? -1 : 1) * Number(amount || 1), unit);
  }
  return date.getTime();
}

export function resolveRange(range: TimeRange, now = Date.now()): { from: number; to: number } {
  const from = parseTime(range.from, now);
  const to = parseTime(range.to, now, true);
  return from < to ? { from, to } : { from: to - 3_600_000, to };
}

export const RANGE_PRESETS: { label: string; range: TimeRange }[] = [
  { label: 'Last 5 minutes', range: { from: 'now-5m', to: 'now' } },
  { label: 'Last 15 minutes', range: { from: 'now-15m', to: 'now' } },
  { label: 'Last hour', range: { from: 'now-1h', to: 'now' } },
  { label: 'Last 3 hours', range: { from: 'now-3h', to: 'now' } },
  { label: 'Last 6 hours', range: { from: 'now-6h', to: 'now' } },
  { label: 'Last 12 hours', range: { from: 'now-12h', to: 'now' } },
  { label: 'Last 24 hours', range: { from: 'now-24h', to: 'now' } },
  { label: 'Today', range: { from: 'now/d', to: 'now' } },
  { label: 'Last 2 days', range: { from: 'now-2d', to: 'now' } },
  { label: 'Last 7 days', range: { from: 'now-7d', to: 'now' } },
  { label: 'Last 30 days', range: { from: 'now-30d', to: 'now' } },
  { label: 'Last 90 days', range: { from: 'now-90d', to: 'now' } },
  { label: 'Last year', range: { from: 'now-1y', to: 'now' } },
];

export function describeRange(range: TimeRange): string {
  const preset = RANGE_PRESETS.find((p) => p.range.from === range.from && p.range.to === range.to);
  if (preset) return preset.label;
  const match = /^now-(\d+)([smhdwMy])$/.exec(range.from);
  if (match && range.to === 'now') return `Last ${match[1]}${match[2]}`;
  const { from, to } = resolveRange(range);
  const format = (ms: number) =>
    new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `${format(from)} to ${format(to)}`;
}

const NICE_INTERVALS = [
  10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10_000, 15_000, 20_000, 30_000, 60_000, 120_000,
  300_000, 600_000, 900_000, 1_200_000, 1_800_000, 3_600_000, 7_200_000, 10_800_000, 21_600_000,
  43_200_000, 86_400_000, 604_800_000, 2_592_000_000,
];

export function pickInterval(rangeMs: number, maxDataPoints: number, minInterval = 1000): number {
  const raw = Math.max(rangeMs / Math.max(maxDataPoints, 1), minInterval);
  return Math.max(NICE_INTERVALS.find((i) => i >= raw * 0.75) ?? raw, minInterval);
}

export function formatInterval(ms: number): string {
  for (const [unit, size] of [['d', UNIT_MS.d], ['h', UNIT_MS.h], ['m', UNIT_MS.m], ['s', UNIT_MS.s]] as const) {
    if (ms >= size && ms % size === 0) return `${ms / size}${unit}`;
  }
  return `${Math.round(ms)}ms`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A short axis label suited to the length of the range. */
export function formatAxisTime(ms: number, rangeMs: number): string {
  const d = new Date(ms);
  if (rangeMs <= 10 * UNIT_MS.m) return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  if (rangeMs <= 36 * UNIT_MS.h) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (rangeMs <= 4 * UNIT_MS.d) return `${d.getDate()}/${d.getMonth() + 1} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (rangeMs <= 400 * UNIT_MS.d) return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export function formatClock(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
