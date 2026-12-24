import type { Field, FieldType, Frame } from './types';

const KNOWN_TYPES: FieldType[] = ['time', 'number', 'string', 'boolean', 'other'];

/** Decodes one frame of a `/api/ds/query` response. */
export function parseFrame(raw: any, refId: string): Frame {
  const schemaFields: any[] = raw?.schema?.fields ?? [];
  const columns: unknown[][] = raw?.data?.values ?? [];
  const entities: any[] = raw?.data?.entities ?? [];
  const fields = schemaFields.map((f, i): Field => {
    const values = [...(columns[i] ?? [])];
    // JSON has no NaN or infinity, so Grafana sends their positions separately.
    for (const at of entities[i]?.NaN ?? []) values[at] = NaN;
    for (const at of entities[i]?.Inf ?? []) values[at] = Infinity;
    for (const at of entities[i]?.NegInf ?? []) values[at] = -Infinity;
    return {
      name: f.name || (f.type === 'time' ? 'Time' : 'Value'),
      type: KNOWN_TYPES.includes(f.type) ? f.type : 'other',
      labels: f.labels && Object.keys(f.labels).length > 0 ? f.labels : undefined,
      config: f.config ?? {},
      values,
    };
  });
  return {
    refId: raw?.schema?.refId ?? refId,
    name: raw?.schema?.name || undefined,
    meta: raw?.schema?.meta,
    fields,
    length: Math.max(0, ...fields.map((f) => f.values.length)),
  };
}

export const withFields = (frame: Frame, fields: Field[]): Frame => ({
  ...frame,
  fields,
  length: Math.max(0, ...fields.map((f) => f.values.length)),
});

export interface Series {
  field: Field;
  frame: Frame;
  times: number[];
}

/** Every numeric field that shares a frame with a time field. */
export function timeSeries(frames: Frame[]): Series[] {
  return frames.flatMap((frame) => {
    const time = frame.fields.find((f) => f.type === 'time');
    if (!time) return [];
    return frame.fields
      .filter((f) => f.type === 'number' || f.type === 'boolean')
      .map((field) => ({
        frame,
        times: time.values as number[],
        field: field.type === 'boolean' ? { ...field, values: field.values.map((v) => (v == null ? null : Number(v))) } : field,
      }));
  });
}

/** Splits a long table (time, label columns, one value) into one frame per label combination. */
export function longToSeries(frame: Frame): Frame[] {
  const time = frame.fields.find((f) => f.type === 'time');
  const keys = frame.fields.filter((f) => f.type === 'string');
  const numbers = frame.fields.filter((f) => f.type === 'number');
  if (!time || keys.length === 0 || numbers.length === 0) return [frame];

  const groups = new Map<string, { labels: Record<string, string>; rows: number[] }>();
  for (let i = 0; i < frame.length; i++) {
    const labels = Object.fromEntries(keys.map((k) => [k.name, String(k.values[i] ?? '')]));
    const id = JSON.stringify(labels);
    const group = groups.get(id) ?? { labels, rows: [] };
    group.rows.push(i);
    groups.set(id, group);
  }
  return [...groups.values()].map(({ labels, rows }) =>
    withFields({ ...frame, name: undefined }, [
      { ...time, values: rows.map((i) => time.values[i]) },
      ...numbers.map((n) => ({ ...n, name: numbers.length === 1 ? 'Value' : n.name, labels, values: rows.map((i) => n.values[i]) })),
    ]),
  );
}
