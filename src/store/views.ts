import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { CardSize } from '@/grafana/layout';
import type { TimeRange, Variables } from '@/grafana/types';
import { newId } from '@/lib/id';

interface CardBase {
  id: string;
  connectionId: string;
  size: CardSize;
  /** Replaces the title from Grafana. */
  title?: string;
}

export interface PanelSource {
  dashboardUid: string;
  dashboardTitle: string;
  panelId: number;
  panelTitle: string;
  panelType: string;
  /** Overrides the dashboard's saved variables. */
  variables?: Variables;
  /** Overrides the dashboard's saved time range. */
  range?: TimeRange;
}

/** The whole panel, drawn as it is in Grafana. */
export interface PanelCard extends CardBase, PanelSource {
  kind: 'panel';
}

/** One number worked out from a panel's data. */
export interface ValueCard extends CardBase, PanelSource {
  kind: 'value';
  reducer: string;
  /** Series to use. Empty means the first one. */
  series?: string;
}

/** How many alert rules are firing, pending, and healthy. */
export interface AlertsCard extends CardBase {
  kind: 'alerts';
}

export type Card = PanelCard | ValueCard | AlertsCard;
export type NewCard = { [K in Card['kind']]: Omit<Extract<Card, { kind: K }>, 'id'> }[Card['kind']];

export interface View {
  id: string;
  name: string;
  cards: Card[];
}

export interface WidgetDefinition {
  id: string;
  name: string;
  cards: Card[];
}

export const HOME = 'home';
export const MAX_WIDGET_CARDS = 6;
/** Android widgets can't be configured one by one, so the app offers a fixed set of places. */
export const ANDROID_SLOTS = 4;

/** Cards can go in a view or a home screen widget. */
export type Container = 'view' | 'widget';

interface ViewState {
  views: View[];
  widgets: WidgetDefinition[];
  createView(name: string): string;
  renameView(id: string, name: string): void;
  deleteView(id: string): void;
  createWidget(name: string): string;
  renameWidget(id: string, name: string): void;
  deleteWidget(id: string): void;
  moveWidget(id: string, by: number): void;
  addCard(container: Container, id: string, card: NewCard): void;
  updateCard(container: Container, id: string, cardId: string, patch: Partial<Card>): void;
  removeCard(container: Container, id: string, cardId: string): void;
  moveCard(container: Container, id: string, cardId: string, by: number): void;
  forgetConnection(connectionId: string): void;
}

const move = <T extends { id: string }>(items: T[], id: string, by: number): T[] => {
  const from = items.findIndex((i) => i.id === id);
  const to = Math.min(items.length - 1, Math.max(0, from + by));
  if (from < 0 || from === to) return items;
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

export const useViews = create<ViewState>()(
  persist(
    (set) => {
      const edit = (container: Container, id: string, change: (cards: Card[]) => Card[]) =>
        set((s) => container === 'view'
          ? { views: s.views.map((v) => (v.id === id ? { ...v, cards: change(v.cards) } : v)) }
          : { widgets: s.widgets.map((w) => (w.id === id ? { ...w, cards: change(w.cards) } : w)) });
      return {
        views: [{ id: HOME, name: 'Home', cards: [] }],
        widgets: [],
        createView(name) {
          const id = newId();
          set((s) => ({ views: [...s.views, { id, name, cards: [] }] }));
          return id;
        },
        renameView: (id, name) => set((s) => ({ views: s.views.map((v) => (v.id === id ? { ...v, name } : v)) })),
        deleteView: (id) => id !== HOME && set((s) => ({ views: s.views.filter((v) => v.id !== id) })),
        createWidget(name) {
          const id = newId();
          set((s) => ({ widgets: [...s.widgets, { id, name, cards: [] }] }));
          return id;
        },
        renameWidget: (id, name) => set((s) => ({ widgets: s.widgets.map((w) => (w.id === id ? { ...w, name } : w)) })),
        deleteWidget: (id) => set((s) => ({ widgets: s.widgets.filter((w) => w.id !== id) })),
        moveWidget: (id, by) => set((s) => ({ widgets: move(s.widgets, id, by) })),
        addCard: (container, id, card) => edit(container, id, (cards) =>
          container === 'widget' && cards.length >= MAX_WIDGET_CARDS ? cards : [...cards, { ...card, id: newId() } as Card]),
        updateCard: (container, id, cardId, patch) => edit(container, id, (cards) => cards.map((c) => (c.id === cardId ? ({ ...c, ...patch } as Card) : c))),
        removeCard: (container, id, cardId) => edit(container, id, (cards) => cards.filter((c) => c.id !== cardId)),
        moveCard: (container, id, cardId, by) => edit(container, id, (cards) => move(cards, cardId, by)),
        forgetConnection: (connectionId) => set((s) => {
          const keep = <T extends { cards: Card[] }>(x: T): T => ({ ...x, cards: x.cards.filter((c) => c.connectionId !== connectionId) });
          return { views: s.views.map(keep), widgets: s.widgets.map(keep) };
        }),
      };
    },
    { name: 'grafapp.views', version: 1, storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Resolves once saved views are in memory. Needed by background updates, which start cold. */
export const viewsLoaded = () =>
  useViews.persist.hasHydrated() ? Promise.resolve() : new Promise<void>((resolve) => { const stop = useViews.persist.onFinishHydration(() => { stop(); resolve(); }); });
