import { CLASSIC_PALETTE, gradientColor, resolveColor } from './colors';
import type { Field, FieldConfig, Frame, MappingResult, Panel, Threshold } from './types';
import { formatUnit, type Formatted, joinFormatted } from './units';

function labelText(labels: Record<string, string> | undefined): string {
  const entries = Object.entries(labels ?? {});
  if (entries.length === 0) return '';
  return `{${entries.map(([k, v]) => `${k}="${v}"`).join(', ')}}`;
}

/** The name to show for a field, using the same precedence as Grafana. */
export function displayName(field: Field, frame: Frame, frames: Frame[]): string {
  const { config } = field;
  if (config.displayName) {
    return config.displayName.replace(/\$\{__(?:field|series)\.(name|displayName|labels)(?:\.([^}]+))?\}/g, (_m, kind, label) =>
      kind === 'labels' ? (label ? (field.labels?.[label] ?? '') : labelText(field.labels)) : (config.displayNameFromDS ?? frame.name ?? field.name),
    );
  }
  if (config.displayNameFromDS) return config.displayNameFromDS;
  if (field.type === 'time' && !field.labels) return field.name;

  const labels = Object.entries(field.labels ?? {});
  const generic = /^(value|Value)$/.test(field.name);
  if (labels.length > 0) {
    // When every series has a single label with the same key, the label's value is enough.
    const peers = frames.flatMap((f) => f.fields.filter((x) => x.type === 'number'));
    const sameKey = labels.length === 1 && peers.every((p) => Object.keys(p.labels ?? {}).join() === labels[0][0]);
    if (sameKey && generic) return labels[0][1];
    return `${generic ? (frame.name ?? '') : field.name}${generic && frame.name ? ' ' : generic ? '' : ' '}${labelText(field.labels)}`.trim();
  }
  if (generic && frame.name) return frame.name;
  if (frames.length > 1 && frame.name && frame.name !== frame.refId) return frame.name;
  return field.name;
}

function matches(matcher: { id: string; options?: any }, field: Field, frame: Frame, frames: Frame[]): boolean {
  const { id, options } = matcher;
  switch (id) {
    case 'byName':
      return displayName(field, frame, frames) === options || field.name === options;
    case 'byRegexp': {
      const parts = /^\/(.*)\/([a-z]*)$/s.exec(String(options ?? ''));
      try {
        return new RegExp(parts ? parts[1] : String(options), parts?.[2] ?? '').test(displayName(field, frame, frames));
      } catch {
        return false;
      }
    }
    case 'byType':
      return field.type === options;
    case 'byTypes':
      return (options ?? []).includes(field.type);
    case 'byFrameRefID':
      return frame.refId === options;
    case 'byNames': {
      const listed = (options?.names ?? []).includes(displayName(field, frame, frames));
      return options?.mode === 'exclude' ? !listed && field.type !== 'time' : listed;
    }
    default:
      return false;
  }
}

function setPath(target: any, path: string, value: unknown) {
  const keys = path.split('.');
  let node = target;
  for (const key of keys.slice(0, -1)) node = node[key] = { ...node[key] };
  node[keys[keys.length - 1]] = value;
}

/** Applies the panel's field defaults and overrides to every field. */
export function applyFieldConfig(frames: Frame[], panel: Panel): Frame[] {
  const defaults = panel.fieldConfig?.defaults ?? {};
  const overrides = panel.fieldConfig?.overrides ?? [];
  return frames.map((frame) => ({
    ...frame,
    fields: frame.fields.map((field) => {
      const fromSource = Object.fromEntries(Object.entries(field.config).filter(([, v]) => v != null));
      const isTime = field.type === 'time';
      const base = isTime ? { displayName: defaults.displayName, custom: defaults.custom } : defaults;
      const config: FieldConfig = {
        ...fromSource,
        ...Object.fromEntries(Object.entries(base).filter(([, v]) => v != null && v !== '')),
        custom: { ...(fromSource.custom as object), ...defaults.custom },
      };
      if (isTime) delete config.displayName;
      for (const override of overrides) {
        if (!matches(override.matcher, field, frame, frames)) continue;
        for (const { id, value } of override.properties) setPath(config, id, value);
      }
      return { ...field, config };
    }),
  }));
}

export function fieldRange(field: Field): { min: number; max: number } {
  let min = field.config.min ?? Infinity;
  let max = field.config.max ?? -Infinity;
  if (field.config.min == null || field.config.max == null) {
    for (const v of field.values) {
      if (typeof v !== 'number') continue;
      if (field.config.min == null && v < min) min = v;
      if (field.config.max == null && v > max) max = v;
    }
  }
  if (!Number.isFinite(min)) min = 0;
  if (!Number.isFinite(max)) max = Math.max(min + 1, 100);
  if (min === max) max = min + 1;
  return { min, max };
}

export function activeThreshold(value: number, config: FieldConfig, range?: { min: number; max: number }): Threshold | undefined {
  const steps = config.thresholds?.steps ?? [];
  const percentage = config.thresholds?.mode === 'percentage' && range;
  const compared = percentage ? ((value - range.min) / (range.max - range.min)) * 100 : value;
  let active = steps[0];
  for (const step of steps) if (step.value == null || compared >= step.value) active = step;
  return active;
}

export function mapValue(value: unknown, config: FieldConfig): MappingResult | null {
  for (const mapping of config.mappings ?? []) {
    if (mapping.type === 'value') {
      const hit = mapping.options[String(value)];
      if (hit && value != null) return hit;
    } else if (mapping.type === 'range') {
      const { from, to, result } = mapping.options;
      const n = typeof value === 'number' ? value : typeof value === 'string' && value !== '' ? Number(value) : NaN;
      if (!Number.isNaN(n) && n >= (from ?? -Infinity) && n <= (to ?? Infinity)) return result;
    } else if (mapping.type === 'regex' && typeof value === 'string') {
      const parts = /^\/(.*)\/([a-z]*)$/s.exec(mapping.options.pattern);
      try {
        const regex = new RegExp(parts ? parts[1] : mapping.options.pattern, parts?.[2] ?? '');
        if (regex.test(value)) {
          const { result } = mapping.options;
          return { ...result, text: result.text != null ? value.replace(regex, result.text) : undefined };
        }
      } catch {
        // An invalid pattern never matches.
      }
    } else if (mapping.type === 'special') {
      const { match, result } = mapping.options;
      const isNaNValue = typeof value === 'number' && Number.isNaN(value);
      if (
        (match === 'null' && value == null) || (match === 'nan' && isNaNValue) ||
        (match === 'null+nan' && (value == null || isNaNValue)) || (match === 'empty' && value === '') ||
        (match === 'true' && value === true) || (match === 'false' && value === false)
      ) return result;
    }
  }
  return null;
}

export interface DisplayValue extends Formatted {
  color: string;
  numeric: number | null;
}

/** Turns a raw value into text and a color, using mappings, units, and thresholds. */
export function display(value: unknown, field: Field, seriesIndex = 0): DisplayValue {
  const { config } = field;
  const numeric = typeof value === 'number' ? value : typeof value === 'boolean' ? Number(value) : null;
  const mapped = mapValue(value, config);
  const color = mapped?.color ? resolveColor(mapped.color) : valueColor(numeric, field, seriesIndex);

  if (mapped?.text) return { prefix: '', text: mapped.text, suffix: '', color, numeric };
  if (value == null || (numeric !== null && Number.isNaN(numeric))) {
    return { prefix: '', text: config.noValue ?? 'No data', suffix: '', color: '#8E8E8E', numeric: null };
  }
  if (field.type === 'time' && typeof value === 'number') {
    const unit = config.unit?.startsWith('dateTime') || config.unit?.startsWith('time:') ? config.unit : 'dateTimeAsIso';
    return { ...formatUnit(value, unit), color, numeric };
  }
  if (typeof value === 'number') return { ...formatUnit(value, config.unit, config.decimals), color, numeric };
  return { prefix: '', text: typeof value === 'object' ? JSON.stringify(value) : String(value), suffix: '', color, numeric };
}

export const displayText = (value: unknown, field: Field) => joinFormatted(display(value, field));

function valueColor(value: number | null, field: Field, seriesIndex: number): string {
  const mode = field.config.color?.mode ?? 'thresholds';
  if (mode === 'thresholds') {
    return value === null ? resolveColor(field.config.thresholds?.steps?.[0]?.color) : resolveColor(activeThreshold(value, field.config, fieldRange(field))?.color);
  }
  if (mode.startsWith('continuous')) {
    const { min, max } = fieldRange(field);
    return (value === null ? null : gradientColor(mode, (value - min) / (max - min))) ?? seriesColor(field, seriesIndex);
  }
  return seriesColor(field, seriesIndex);
}

/** The one color that identifies a series. */
export function seriesColor(field: Field, index: number): string {
  const { color } = field.config;
  if ((color?.mode === 'fixed' || color?.mode === 'shades') && color.fixedColor) return resolveColor(color.fixedColor);
  if (color?.mode === 'palette-classic-by-name') {
    let hash = 0;
    for (const c of field.name + labelText(field.labels)) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
    return CLASSIC_PALETTE[Math.abs(hash) % CLASSIC_PALETTE.length];
  }
  if (color?.mode === 'thresholds') {
    const last = [...field.values].reverse().find((v) => typeof v === 'number') as number | undefined;
    if (last !== undefined) return resolveColor(activeThreshold(last, field.config, fieldRange(field))?.color);
  }
  return CLASSIC_PALETTE[index % CLASSIC_PALETTE.length];
}
