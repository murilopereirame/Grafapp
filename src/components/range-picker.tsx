import { useState } from 'react';

import { describeRange, RANGE_PRESETS } from '@/grafana/time';
import type { TimeRange } from '@/grafana/types';
import { Chip } from '@/ui/basics';
import { SelectSheet } from '@/ui/sheet';

const key = (r: TimeRange) => `${r.from}|${r.to}`;

export function RangePicker({ range, onChange }: { range: TimeRange; onChange: (range: TimeRange) => void }) {
  const [open, setOpen] = useState(false);
  const options = RANGE_PRESETS.map((p) => ({ value: key(p.range), label: p.label }));
  if (!options.some((o) => o.value === key(range))) options.unshift({ value: key(range), label: describeRange(range) });
  return (
    <>
      <Chip icon="clock" label={describeRange(range)} trailing="down" onPress={() => setOpen(true)} accessibilityLabel={`Time range: ${describeRange(range)}`} />
      <SelectSheet title="Time range" visible={open} options={options} selected={[key(range)]} onClose={() => setOpen(false)}
        onChange={([value]) => { const [from, to] = value.split('|'); onChange({ from, to }); }} />
    </>
  );
}
