import type { Field } from './types';

export const REDUCERS: { id: string; label: string }[] = [
  { id: 'lastNotNull', label: 'Last' },
  { id: 'mean', label: 'Average' },
  { id: 'min', label: 'Minimum' },
  { id: 'max', label: 'Maximum' },
  { id: 'sum', label: 'Total' },
  { id: 'firstNotNull', label: 'First' },
  { id: 'range', label: 'Range' },
  { id: 'delta', label: 'Increase' },
  { id: 'diff', label: 'Difference' },
  { id: 'count', label: 'Count' },
];

const isPresent = (v: unknown) => v !== null && v !== undefined && !(typeof v === 'number' && Number.isNaN(v));

export function reduceField(field: Field, reducer: string): unknown {
  const values = field.values;
  switch (reducer) {
    case 'last':
      return values[values.length - 1] ?? null;
    case 'first':
      return values[0] ?? null;
    case 'lastNotNull':
    case 'current':
      for (let i = values.length - 1; i >= 0; i--) if (isPresent(values[i])) return values[i];
      return null;
    case 'firstNotNull':
      return values.find(isPresent) ?? null;
    case 'count':
      return values.length;
    case 'countAll':
      return values.length;
    case 'distinctCount':
      return new Set(values).size;
    case 'uniqueValues':
    case 'allValues':
      return (reducer === 'allValues' ? values : [...new Set(values)]).join(', ');
  }

  const numbers = values.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  if (numbers.length === 0) return null;
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (const n of numbers) {
    sum += n;
    if (n < min) min = n;
    if (n > max) max = n;
  }
  const mean = sum / numbers.length;
  switch (reducer) {
    case 'sum':
    case 'total':
      return sum;
    case 'min':
      return min;
    case 'max':
      return max;
    case 'range':
      return max - min;
    case 'diff':
      return numbers[numbers.length - 1] - numbers[0];
    case 'diffperc':
      return numbers[0] === 0 ? null : (numbers[numbers.length - 1] - numbers[0]) / numbers[0];
    case 'delta':
      // Counts increases only, so a counter that resets still gives the right total.
      return numbers.reduce((total, n, i) => (i === 0 ? 0 : total + (n >= numbers[i - 1] ? n - numbers[i - 1] : n)), 0);
    case 'variance':
    case 'stdDev': {
      const variance = numbers.reduce((total, n) => total + (n - mean) ** 2, 0) / numbers.length;
      return reducer === 'variance' ? variance : Math.sqrt(variance);
    }
    case 'median':
    default: {
      const percentile = reducer === 'median' ? 50 : Number(/^p(\d+)$/.exec(reducer)?.[1] ?? NaN);
      if (Number.isNaN(percentile)) return mean;
      const sorted = [...numbers].sort((a, b) => a - b);
      return sorted[Math.min(sorted.length - 1, Math.round((percentile / 100) * (sorted.length - 1)))];
    }
  }
}

export const reducerLabel = (id: string) => REDUCERS.find((r) => r.id === id)?.label ?? id;
