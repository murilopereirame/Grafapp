export interface Scale {
  min: number;
  max: number;
  ticks: number[];
}

/** Round axis ticks that cover the data. Bounds set in Grafana are kept exactly. */
export function niceScale(dataMin: number, dataMax: number, count: number, fixedMin?: number | null, fixedMax?: number | null, base = 10): Scale {
  let min = fixedMin ?? dataMin;
  let max = fixedMax ?? dataMax;
  if (!Number.isFinite(min) || !Number.isFinite(max)) [min, max] = [0, 1];
  if (min > max) [min, max] = [max, min];
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    if (fixedMin == null) min -= pad;
    if (fixedMax == null || min === max) max += pad;
  }
  const rough = (max - min) / Math.max(count, 1);
  const power = base ** Math.floor(Math.log(rough) / Math.log(base));
  const steps = base === 2 ? [1, 2] : [1, 2, 2.5, 5, 10];
  const step = power * (steps.find((s) => s * power >= rough) ?? steps[steps.length - 1]);
  if (fixedMin == null) min = Math.floor(min / step + 1e-9) * step;
  if (fixedMax == null) max = Math.ceil(max / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step - 1e-9) * step; t <= max + step * 1e-6; t += step) ticks.push(Math.abs(t) < step * 1e-9 ? 0 : t);
  return { min, max, ticks };
}

const TIME_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10_800, 21_600, 43_200, 86_400, 172_800, 604_800, 1_209_600, 2_592_000, 7_776_000, 31_536_000].map((s) => s * 1000);

/** Ticks on round local times. */
export function timeTicks(from: number, to: number, count: number): number[] {
  const step = TIME_STEPS.find((s) => s >= (to - from) / Math.max(count, 1)) ?? TIME_STEPS[TIME_STEPS.length - 1];
  const offset = new Date(from).getTimezoneOffset() * -60_000;
  const ticks: number[] = [];
  for (let t = Math.ceil((from + offset) / step) * step - offset; t <= to; t += step) ticks.push(t);
  return ticks;
}

/** Index of the time closest to `target`. Times must be ascending. */
export function nearestIndex(times: number[], target: number): number {
  let low = 0;
  let high = times.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (times[mid] < target) low = mid + 1;
    else high = mid;
  }
  return low > 0 && Math.abs(times[low - 1] - target) <= Math.abs(times[low] - target) ? low - 1 : low;
}
