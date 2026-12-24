import { allPanels, type PanelData } from '@/grafana/query';
import { type SummaryItem, summarize } from '@/grafana/summary';
import type { Dashboard, Panel, TimeRange, Variables } from '@/grafana/types';
import { initialVariables } from '@/grafana/variables';
import { panelTitle } from '@/grafana/layout';

import type { PanelCard, ValueCard } from './views';

export const DEFAULT_RANGE: TimeRange = { from: 'now-6h', to: 'now' };

export interface ResolvedCard {
  dashboard: Dashboard;
  panel: Panel;
  range: TimeRange;
  variables: Variables;
  title: string;
}

/** Combines a saved card with the current version of its dashboard. */
export function resolveCard(card: PanelCard | ValueCard, dashboard: Dashboard): ResolvedCard {
  const panel = allPanels(dashboard).find((p) => p.id === card.panelId);
  if (!panel) throw new Error('This panel was removed from its dashboard.');
  const variables = { ...initialVariables(dashboard.templating?.list), ...card.variables };
  return { dashboard, panel, variables, range: card.range ?? dashboard.time ?? DEFAULT_RANGE, title: card.title || panelTitle(panel, dashboard, variables) || dashboard.title };
}

export function pickValue(card: ValueCard, data: PanelData, panel: Panel): SummaryItem | undefined {
  const items = summarize(data.frames, panel, card.reducer);
  return (card.series && items.find((i) => i.title === card.series)) || items[0];
}
