import type { Container, NewCard, PanelSource } from '@/store/views';

const WIDE = /^(timeseries|graph|trend|barchart|state-timeline|status-history|table|table-old|logs|bargauge|alertlist)$/;
const TALL = /^(table|table-old|logs)$/;

/** Views start with the whole panel, widgets with one value, since that's what fits. */
export function defaultCard(container: Container, source: PanelSource & { connectionId: string }): NewCard {
  if (container === 'widget') return { kind: 'value', reducer: 'lastNotNull', size: 'small', ...source };
  return { kind: 'panel', size: TALL.test(source.panelType) ? 'large' : WIDE.test(source.panelType) ? 'wide' : 'small', ...source };
}
