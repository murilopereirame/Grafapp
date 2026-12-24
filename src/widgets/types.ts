import type { WidgetRow } from '@/store/cards';

export interface WidgetContent {
  name: string;
  rows: WidgetRow[];
  /** When the values were read, already formatted, because widgets have no locale data. */
  updated: string;
  /** Opened when the widget is tapped. */
  url: string;
  /** Shown instead of the rows when there's nothing to show yet. */
  problem?: string;
}

/** Widget props are stored as property lists, which can't hold null, so the content travels as JSON. */
export interface WidgetProps {
  data: string;
}

export interface IosWidgetData {
  first?: string;
  widgets: Record<string, WidgetContent>;
}
