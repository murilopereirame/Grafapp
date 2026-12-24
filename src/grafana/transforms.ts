import { displayName } from './fields';
import { withFields } from './frames';
import { reduceField, reducerLabel } from './reduce';
import type { Field, Frame, Transformation } from './types';

const compare = (a: unknown, b: unknown) =>
  a == null ? (b == null ? 0 : -1) : b == null ? 1
    : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));

const reorder = (frame: Frame, rows: number[]) =>
  withFields(frame, frame.fields.map((f) => ({ ...f, values: rows.map((i) => f.values[i]) })));

const toRegex = (pattern: string) => {
  const parts = /^\/(.*)\/([a-z]*)$/s.exec(pattern);
  return new RegExp(parts ? parts[1] : pattern, parts?.[2] ?? '');
};

const labelledName = (field: Field, frame: Frame, frames: Frame[]) => {
  const name = displayName(field, frame, frames);
  return name === 'Value' && frame.refId && frames.length > 1 ? `Value #${frame.refId}` : name;
};

/** Joins frames on a shared field, giving one wide table. */
export function joinByField(frames: Frame[], byField?: string, mode = 'outer'): Frame[] {
  const keyed = frames
    .map((frame) => ({ frame, key: byField ? frame.fields.find((f) => displayName(f, frame, frames) === byField || f.name === byField) : frame.fields.find((f) => f.type === 'time') }))
    .filter((x): x is { frame: Frame; key: Field } => !!x.key);
  if (keyed.length <= 1) return frames;

  const indexes = keyed.map(({ key }) => new Map(key.values.map((v, i) => [v, i])));
  let keys = [...new Set(keyed.flatMap(({ key }) => key.values))];
  if (mode === 'inner') keys = keys.filter((k) => indexes.every((index) => index.has(k)));
  if (keyed[0].key.type === 'time') keys.sort(compare);

  const fields: Field[] = [{ ...keyed[0].key, values: keys }];
  keyed.forEach(({ frame, key }, i) => {
    for (const field of frame.fields) {
      if (field === key) continue;
      const name = labelledName(field, frame, frames);
      fields.push({
        ...field,
        name,
        labels: undefined,
        config: { ...field.config, displayNameFromDS: undefined },
        values: keys.map((k) => { const at = indexes[i].get(k); return at === undefined ? null : field.values[at]; }),
      });
    }
  });
  return [withFields({ refId: 'joined', fields: [], length: 0 }, fields)];
}

/** Stacks frames into one table, matching columns by name and turning labels into columns. */
export function mergeFrames(input: Frame[]): Frame[] {
  const frames = input.filter((f) => f.fields.length > 0);
  if (frames.length <= 1) return frames;
  const columns = new Map<string, Field>();
  const rows = new Map<string, Record<string, unknown>>();
  let unique = 0;

  for (const frame of frames) {
    const names = frame.fields.map((f) => (f.type === 'number' ? labelledName({ ...f, labels: undefined }, { ...frame, name: undefined }, frames) : f.name));
    frame.fields.forEach((f, i) => { if (!columns.has(names[i])) columns.set(names[i], { ...f, name: names[i], labels: undefined, values: [] }); });
    for (let i = 0; i < frame.length; i++) {
      const row = Object.fromEntries(frame.fields.map((f, c) => [names[c], f.values[i]]));
      // Rows merge when every column they share, apart from measured values, is equal.
      const key = frame.fields.flatMap((f, c) => (f.type === 'number' ? [] : [`${names[c]}=${f.values[i]}`])).sort().join('|') || `#${unique++}`;
      const existing = rows.get(key);
      const clash = existing && Object.keys(row).some((k) => existing[k] != null && row[k] != null && existing[k] !== row[k]);
      if (existing && !clash) Object.assign(existing, row);
      else rows.set(clash ? `${key}#${unique++}` : key, row);
    }
  }
  const all = [...rows.values()];
  return [withFields({ refId: 'merged', fields: [], length: 0 }, [...columns.values()].map((f) => ({ ...f, values: all.map((r) => r[f.name] ?? null) })))];
}

function organize(frame: Frame, frames: Frame[], options: any): Frame {
  const { excludeByName = {}, includeByName = {}, indexByName = {}, renameByName = {} } = options ?? {};
  const including = Object.keys(includeByName).length > 0;
  const named = frame.fields.map((field, i) => ({ field, name: displayName(field, frame, frames), i }));
  return withFields(frame, named
    .filter(({ name }) => !excludeByName[name] && (!including || includeByName[name]))
    .sort((a, b) => (indexByName[a.name] ?? a.i) - (indexByName[b.name] ?? b.i))
    .map(({ field, name }) => (renameByName[name] ? { ...field, config: { ...field.config, displayName: renameByName[name] } } : field)));
}

function filterByName(frame: Frame, frames: Frame[], options: any): Frame {
  const test = (rule: any, name: string) => rule?.names?.includes(name) || (rule?.pattern ? toRegex(rule.pattern).test(name) : false);
  return withFields(frame, frame.fields.filter((f) => {
    const name = displayName(f, frame, frames);
    if (options?.include && (options.include.names || options.include.pattern) && !test(options.include, name)) return false;
    return !(options?.exclude && test(options.exclude, name));
  }));
}

function reduceToRows(frames: Frame[], options: any): Frame[] {
  const reducers: string[] = options?.reducers ?? ['max'];
  if (options?.mode === 'reduceFields') {
    return frames.map((f) => withFields(f, f.fields.filter((x) => x.type === 'number').map((x) => ({ ...x, values: [reduceField(x, reducers[0])] }))));
  }
  const source = frames.flatMap((frame) => frame.fields.filter((f) => f.type === 'number').map((field) => ({ field, frame })));
  const labelKeys = options?.labelsToFields ? [...new Set(source.flatMap(({ field }) => Object.keys(field.labels ?? {})))] : [];
  return [withFields({ refId: 'reduced', fields: [], length: 0 }, [
    { name: 'Field', type: 'string', config: {}, values: source.map(({ field, frame }) => displayName(field, frame, frames)) },
    ...labelKeys.map((k): Field => ({ name: k, type: 'string', config: {}, values: source.map(({ field }) => field.labels?.[k] ?? null) })),
    ...reducers.map((r): Field => ({ name: reducerLabel(r), type: 'number', config: { ...source[0]?.field.config, displayName: undefined, displayNameFromDS: undefined }, values: source.map(({ field }) => reduceField(field, r)) })),
  ])];
}

function groupBy(frame: Frame, frames: Frame[], options: any): Frame {
  const settings: Record<string, any> = options?.fields ?? {};
  const named = frame.fields.map((field) => ({ field, rule: settings[displayName(field, frame, frames)] }));
  const keys = named.filter((n) => n.rule?.operation === 'groupby').map((n) => n.field);
  if (keys.length === 0) return frame;
  const groups = new Map<string, number[]>();
  for (let i = 0; i < frame.length; i++) {
    const id = JSON.stringify(keys.map((k) => k.values[i]));
    groups.set(id, [...(groups.get(id) ?? []), i]);
  }
  const rows = [...groups.values()];
  return withFields(frame, [
    ...keys.map((k) => ({ ...k, values: rows.map((r) => k.values[r[0]]) })),
    ...named.filter((n) => n.rule?.operation === 'aggregate').flatMap(({ field }) =>
      (settings[displayName(field, frame, frames)].aggregations ?? []).map((agg: string): Field => ({
        ...field, name: `${field.name} (${agg})`, type: 'number', config: { ...field.config, displayNameFromDS: undefined },
        values: rows.map((r) => reduceField({ ...field, values: r.map((i) => field.values[i]) }, agg)),
      }))),
  ]);
}

function calculate(frame: Frame, frames: Frame[], options: any): Frame {
  const numbers = frame.fields.filter((f) => f.type === 'number');
  const pick = (name: string) => numbers.find((f) => displayName(f, frame, frames) === name || f.name === name);
  const rows = Array.from({ length: frame.length }, (_, i) => i);
  let values: unknown[];
  let name: string = options?.alias;
  if (options?.mode === 'binary') {
    const read = (side: any) => {
      const key = typeof side === 'object' ? (side?.matcher?.options ?? side?.fixed) : side;
      const field = pick(String(key));
      return (i: number) => (field ? (field.values[i] as number) : Number(key));
    };
    const { left, right, operator = '+' } = options.binary ?? {};
    const [l, r] = [read(left), read(right)];
    const ops: Record<string, (a: number, b: number) => number> = { '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b };
    values = rows.map((i) => (ops[operator] ?? ops['+'])(l(i), r(i)));
    name ||= 'Result';
  } else {
    const include: string[] | undefined = options?.reduce?.include;
    const used = include?.length ? numbers.filter((f) => include.includes(displayName(f, frame, frames))) : numbers;
    const reducer = options?.reduce?.reducer ?? 'sum';
    values = rows.map((i) => reduceField({ name: '', type: 'number', config: {}, values: used.map((f) => f.values[i]) }, reducer));
    name ||= reducerLabel(reducer);
  }
  const result: Field = { name, type: 'number', config: {}, values };
  return withFields(frame, options?.replaceFields ? [...frame.fields.filter((f) => f.type === 'time'), result] : [...frame.fields, result]);
}

const labelsToFields = (frame: Frame): Frame => {
  const labels = new Map(frame.fields.flatMap((f) => Object.entries(f.labels ?? {})));
  const [time, rest] = [frame.fields.filter((f) => f.type === 'time'), frame.fields.filter((f) => f.type !== 'time')];
  return withFields(frame, [
    ...time,
    ...[...labels].map(([name, value]): Field => ({ name, type: 'string', config: {}, values: Array(frame.length).fill(value) })),
    ...rest.map((f) => ({ ...f, labels: undefined, config: { ...f.config, displayNameFromDS: undefined } })),
  ]);
};

/** Runs a panel's transformations. Names of any the app doesn't know are returned in `skipped`. */
export function transform(input: Frame[], transformations: Transformation[] = []): { frames: Frame[]; skipped: string[] } {
  let frames = input;
  const skipped: string[] = [];
  for (const { id, options, disabled } of transformations) {
    if (disabled) continue;
    const current = frames;
    try {
      switch (id) {
        case 'organize':
          frames = current.map((f) => organize(f, current, options));
          break;
        case 'filterFieldsByName':
          frames = current.map((f) => filterByName(f, current, options)).filter((f) => f.fields.length > 0);
          break;
        case 'filterByRefId':
          frames = options?.include ? current.filter((f) => toRegex(options.include).test(f.refId ?? '')) : current;
          break;
        case 'renameByRegex':
          frames = current.map((f) => withFields(f, f.fields.map((x) => {
            const name = displayName(x, f, current);
            const renamed = name.replace(toRegex(options?.regex ?? ''), options?.renamePattern ?? '');
            return renamed === name || x.type === 'time' ? x : { ...x, config: { ...x.config, displayName: renamed } };
          })));
          break;
        case 'reduce':
          frames = reduceToRows(current, options);
          break;
        case 'sortBy':
          frames = current.map((f) => {
            const rule = options?.sort?.[0];
            const field = f.fields.find((x) => displayName(x, f, current) === rule?.field);
            if (!field) return f;
            const rows = Array.from({ length: f.length }, (_, i) => i).sort((a, b) => compare(field.values[a], field.values[b]) * (rule.desc ? -1 : 1));
            return reorder(f, rows);
          });
          break;
        case 'limit':
          frames = current.map((f) => reorder(f, Array.from({ length: Math.min(f.length, Number(options?.limitField ?? 10)) }, (_, i) => i)));
          break;
        case 'merge':
          frames = mergeFrames(current);
          break;
        case 'joinByField':
        case 'seriesToColumns':
          frames = joinByField(current, options?.byField, options?.mode);
          break;
        case 'groupBy':
          frames = current.map((f) => groupBy(f, current, options));
          break;
        case 'calculateField':
          frames = current.map((f) => calculate(f, current, options));
          break;
        case 'labelsToFields':
          frames = options?.mode === 'rows' ? current : mergeFrames(current.map(labelsToFields));
          break;
        default:
          skipped.push(id);
      }
    } catch {
      frames = current;
      skipped.push(id);
    }
  }
  return { frames, skipped };
}
