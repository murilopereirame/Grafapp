import widget from './grafana-widget';
import type { WidgetContent } from './types';

/** Hands every widget's content to the one configurable iOS widget, which picks by id. */
export function publish(contents: { id: string; content: WidgetContent }[]) {
  widget.setConfigurationParameterEnum('widget', contents.map(({ id, content }) => ({ name: content.name, value: id })));
  widget.updateSnapshot({ data: JSON.stringify({ first: contents[0]?.id, widgets: Object.fromEntries(contents.map((c) => [c.id, c.content])) }) });
}
