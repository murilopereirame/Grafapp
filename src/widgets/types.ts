import type { Drawing } from './drawing';

export interface WidgetCard {
  title: string;
  /** The card as one value, for the smallest widgets. */
  value: string;
  color: string;
  spark: number[];
  /** The card's chart, drawn by native code in the widget. */
  drawing: Drawing;
  /** Opened when the card is tapped. */
  url: string;
}

export interface WidgetContent {
  name: string;
  cards: WidgetCard[];
  /** When the values were read, already formatted. */
  updated: string;
  /** Shown instead of the cards when there's nothing to show yet. */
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
