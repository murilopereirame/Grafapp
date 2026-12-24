import type { Dashboard, GridPos, Panel, Variables } from './types';
import { ALL, concreteOptions, interpolate } from './variables';

export interface Placed<T> {
  item: T;
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const GAP = 12;
export const ROW_HEADER_HEIGHT = 36;

const repeatValues = (name: string, dashboard: Dashboard, variables: Variables): string[] => {
  const selected = variables[name] ?? [];
  if (!selected.includes(ALL)) return selected;
  return concreteOptions(dashboard.templating?.list?.find((v) => v.name === name));
};

export const panelTitle = (panel: Panel, dashboard: Dashboard, variables: Variables): string =>
  interpolate(panel.title ?? '', { variables: { ...variables, ...panel.scopedVars }, definitions: dashboard.templating?.list, dsType: undefined })
    .replace(/^\{(.*)\}$/, '$1');

/** A dashboard's panels in reading order, with repeats expanded and collapsed rows folded away. */
export function flattenPanels(dashboard: Dashboard, variables: Variables, open: ReadonlySet<number> = new Set()): Panel[] {
  const bySpot = (a: Panel, b: Panel) => (a.gridPos?.y ?? 0) - (b.gridPos?.y ?? 0) || (a.gridPos?.x ?? 0) - (b.gridPos?.x ?? 0);
  const sorted = [...dashboard.panels].sort(bySpot);
  const result: Panel[] = [];
  let offset = 0;

  const place = (panel: Panel, scopedVars?: Variables) => {
    const grid: GridPos = panel.gridPos ?? { x: 0, y: 0, w: 12, h: 8 };
    const values = panel.repeat ? repeatValues(panel.repeat, dashboard, variables) : [];
    if (values.length === 0) {
      result.push({ ...panel, scopedVars, gridPos: { ...grid, y: grid.y + offset } });
      return;
    }
    const horizontal = panel.repeatDirection !== 'v';
    const perRow = horizontal ? Math.min(values.length, panel.maxPerRow || 4) : 1;
    const w = horizontal ? Math.floor(24 / perRow) : grid.w;
    values.forEach((value, i) => {
      result.push({
        ...panel,
        scopedVars: { ...scopedVars, [panel.repeat!]: [value] },
        gridPos: { w, h: grid.h, x: horizontal ? (i % perRow) * w : grid.x, y: grid.y + offset + Math.floor(i / perRow) * grid.h },
      });
    });
    offset += (Math.ceil(values.length / perRow) - 1) * grid.h;
  };

  // Panels after an open row belong to it until the next row.
  const sections: { row?: Panel; panels: Panel[] }[] = [{ panels: [] }];
  for (const panel of sorted) {
    if (panel.type === 'row') sections.push({ row: panel, panels: panel.collapsed ? [...(panel.panels ?? [])].sort(bySpot) : [] });
    else sections[sections.length - 1].panels.push(panel);
  }
  for (const { row, panels } of sections) {
    const values = row?.repeat ? repeatValues(row.repeat, dashboard, variables) : [];
    const copies = values.length > 0 ? values : [undefined];
    const top = row?.gridPos?.y ?? 0;
    const bottom = Math.max(top + 1, ...panels.map((p) => (p.gridPos?.y ?? 0) + (p.gridPos?.h ?? 8)));
    copies.forEach((value, i) => {
      const scoped = value === undefined ? undefined : { [row!.repeat!]: [value] };
      if (i > 0) offset += bottom - top;
      // A tap on a row flips it from how the dashboard was saved.
      const collapsed = !!row?.collapsed !== open.has(row?.id ?? -1);
      if (row) result.push({ ...row, collapsed, scopedVars: scoped, gridPos: { x: 0, w: 24, h: 1, y: top + offset } });
      if (row && collapsed) {
        if (!row.collapsed) offset -= bottom - top - 1;
        return;
      }
      panels.forEach((p) => place(p, scoped));
      if (row?.collapsed) offset += bottom - top - 1;
    });
  }
  return result;
}

const COMPACT = /^(stat|singlestat|gauge)$/;

/** Positions panels: Grafana's own 24-column grid when wide, a readable stack on phones. */
export function layoutPanels(panels: Panel[], width: number): { placed: Placed<Panel>[]; height: number } {
  const key = (p: Panel) => `${p.id}:${JSON.stringify(p.scopedVars ?? '')}`;
  const placed: Placed<Panel>[] = [];

  if (width >= 700) {
    // The rows of the grid that are only a row header keep a fixed height, the rest scale.
    const unit = 34;
    const column = (width + GAP) / 24;
    for (const item of panels) {
      const g = item.gridPos!;
      placed.push({
        item, key: key(item), x: g.x * column, y: g.y * unit, width: g.w * column - GAP,
        height: item.type === 'row' ? ROW_HEADER_HEIGHT - GAP : Math.max(g.h, 2) * unit - GAP,
      });
    }
    return { placed, height: Math.max(0, ...placed.map((p) => p.y + p.height)) };
  }

  let y = 0;
  let half: Placed<Panel> | null = null;
  for (const item of panels) {
    if (item.type === 'row') {
      if (half) { y += half.height + GAP; half = null; }
      placed.push({ item, key: key(item), x: 0, y, width, height: ROW_HEADER_HEIGHT });
      y += ROW_HEADER_HEIGHT + GAP / 2;
      continue;
    }
    const small = COMPACT.test(item.type) && (item.gridPos?.w ?? 24) <= 12;
    if (small) {
      const cell = (width - GAP) / 2;
      const spot: Placed<Panel> = { item, key: key(item), x: half ? cell + GAP : 0, y, width: cell, height: 132 };
      placed.push(spot);
      if (half) { y += 132 + GAP; half = null; } else half = spot;
      continue;
    }
    if (half) { half.width = width; y += half.height + GAP; half = null; }
    const height = COMPACT.test(item.type) ? 132 : Math.min(420, Math.max(200, (item.gridPos?.h ?? 8) * 32));
    placed.push({ item, key: key(item), x: 0, y, width, height });
    y += height + GAP;
  }
  if (half) { half.width = width; y += half.height + GAP; }
  return { placed, height: Math.max(0, y - GAP) };
}

export type CardSize = 'small' | 'wide' | 'large';

export const columnsFor = (width: number) => (width >= 1300 ? 6 : width >= 700 ? 4 : 2);

/** Packs cards of a custom view into a grid, filling gaps left by wider cards. */
export function layoutCards<T extends { id: string; size: CardSize }>(items: T[], width: number): { placed: Placed<T>[]; height: number } {
  const columns = columnsFor(width);
  const cell = (width - GAP * (columns - 1)) / columns;
  const rowHeight = Math.min(170, Math.max(140, cell * 0.86));
  const taken = new Set<string>();
  const placed = items.map((item): Placed<T> => {
    const w = item.size === 'small' ? 1 : 2;
    const h = item.size === 'large' ? 2 : 1;
    for (let row = 0; ; row++) {
      for (let col = 0; col + w <= columns; col++) {
        const spots = Array.from({ length: w * h }, (_, i) => `${row + Math.floor(i / w)}:${col + (i % w)}`);
        if (spots.some((s) => taken.has(s))) continue;
        spots.forEach((s) => taken.add(s));
        return { item, key: item.id, x: col * (cell + GAP), y: row * (rowHeight + GAP), width: w * cell + (w - 1) * GAP, height: h * rowHeight + (h - 1) * GAP };
      }
    }
  });
  return { placed, height: Math.max(0, ...placed.map((p) => p.y + p.height)) };
}
