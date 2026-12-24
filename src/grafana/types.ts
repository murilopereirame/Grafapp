/** The parts of Grafana's dashboard model (classic v1 schema) and API that the app uses. */

export type DataSourceRef = { uid?: string; type?: string } | string | null | undefined;

export interface Target {
  refId: string;
  hide?: boolean;
  datasource?: DataSourceRef;
  [key: string]: unknown;
}

export interface Threshold {
  color: string;
  value: number | null;
}

export type ValueMapping =
  | { type: 'value'; options: Record<string, MappingResult> }
  | { type: 'range'; options: { from: number | null; to: number | null; result: MappingResult } }
  | { type: 'regex'; options: { pattern: string; result: MappingResult } }
  | { type: 'special'; options: { match: string; result: MappingResult } };

export interface MappingResult {
  text?: string;
  color?: string;
}

export interface FieldConfig {
  displayName?: string;
  displayNameFromDS?: string;
  unit?: string;
  decimals?: number | null;
  min?: number | null;
  max?: number | null;
  noValue?: string;
  color?: { mode?: string; fixedColor?: string; seriesBy?: string };
  thresholds?: { mode?: 'absolute' | 'percentage'; steps?: Threshold[] };
  mappings?: ValueMapping[];
  custom?: Record<string, any>;
}

export interface FieldOverride {
  matcher: { id: string; options?: any };
  properties: { id: string; value?: any }[];
}

export interface GridPos {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Transformation {
  id: string;
  disabled?: boolean;
  options?: any;
}

export interface Panel {
  id: number;
  type: string;
  title?: string;
  description?: string;
  datasource?: DataSourceRef;
  targets?: Target[];
  gridPos?: GridPos;
  options?: Record<string, any>;
  fieldConfig?: { defaults?: FieldConfig; overrides?: FieldOverride[] };
  transformations?: Transformation[];
  panels?: Panel[];
  collapsed?: boolean;
  repeat?: string;
  repeatDirection?: 'h' | 'v';
  maxPerRow?: number;
  libraryPanel?: { uid: string; name?: string };
  maxDataPoints?: number | null;
  interval?: string | null;
  timeFrom?: string | null;
  timeShift?: string | null;
  /** Set by the app on panels created by `repeat`. */
  scopedVars?: Variables;
}

export interface VariableOption {
  text: string;
  value: string;
}

export interface DashboardVariable {
  name: string;
  label?: string;
  type: string;
  hide?: number | string;
  multi?: boolean;
  includeAll?: boolean;
  allValue?: string | null;
  query?: any;
  definition?: string;
  regex?: string;
  sort?: number;
  datasource?: DataSourceRef;
  current?: { text?: string | string[]; value?: string | string[] };
  options?: { text: string | string[]; value: string | string[]; selected?: boolean }[];
}

export interface Dashboard {
  uid: string;
  title: string;
  description?: string;
  tags?: string[];
  timezone?: string;
  time?: { from: string; to: string };
  refresh?: string | boolean;
  panels: Panel[];
  templating?: { list?: DashboardVariable[] };
}

/** Variable name to the selected value(s). */
export type Variables = Record<string, string[]>;

export interface SearchHit {
  uid: string;
  title: string;
  tags: string[];
  isStarred: boolean;
  folderUid?: string;
  folderTitle?: string;
  url: string;
}

export interface DataSourceInfo {
  uid: string;
  name: string;
  type: string;
  isDefault?: boolean;
}

export interface FrontendSettings {
  namespace?: string;
  version?: string;
  rendererAvailable?: boolean;
  dataSources: DataSourceInfo[];
}

export interface AlertRule {
  uid: string;
  name: string;
  folder: string;
  group: string;
  state: 'firing' | 'pending' | 'inactive' | 'recovering' | 'nodata' | 'error' | string;
  health?: string;
  labels: Record<string, string>;
  annotations: Record<string, string>;
  activeAt?: string;
  dashboardUid?: string;
  panelId?: number;
}

export type FieldType = 'time' | 'number' | 'string' | 'boolean' | 'other';

export interface Field {
  name: string;
  type: FieldType;
  labels?: Record<string, string>;
  config: FieldConfig;
  values: unknown[];
}

export interface Frame {
  refId?: string;
  name?: string;
  fields: Field[];
  length: number;
  meta?: { type?: string; preferredVisualisationType?: string; [key: string]: unknown };
}

export interface TimeRange {
  from: string;
  to: string;
}
