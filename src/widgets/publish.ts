import { slots } from './slot-widgets';
import type { WidgetContent } from './types';

/** Android widgets can't be configured one by one, so the nth widget shows the nth definition. */
export function publish(contents: { id: string; content: WidgetContent }[]) {
  slots.forEach((slot, i) => slot.updateSnapshot({ data: contents[i] ? JSON.stringify(contents[i].content) : '' }));
}
