import { type ReactNode, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import type { Placed } from '@/grafana/layout';
import { useTheme } from '@/ui/theme';

interface CanvasProps<T> {
  layout: (width: number) => { placed: Placed<T>[]; height: number };
  /** `visible` turns false for tiles far off screen, which shouldn't run queries yet. */
  render: (placed: Placed<T>, visible: boolean) => ReactNode;
  /** Gets the margin at the sides, so that filters line up with the tiles. */
  header?: (inset: number) => ReactNode;
  footer?: ReactNode;
  refreshing: boolean;
  onRefresh: () => void;
}

const STEP = 200;

/** A scrolling area of absolutely placed tiles that only loads what's near the viewport. */
export function Canvas<T>({ layout, render, header, footer, refreshing, onRefresh }: CanvasProps<T>) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [view, setView] = useState({ top: 0, height: 900 });
  const [headerHeight, setHeaderHeight] = useState(0);
  const inset = width >= 700 ? 24 : 16;
  const inner = Math.max(0, width - inset * 2);
  const { placed, height } = inner > 0 ? layout(inner) : { placed: [], height: 0 };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentInsetAdjustmentBehavior="automatic"
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setWidth(w);
        setView((v) => ({ ...v, height: h }));
      }}
      scrollEventThrottle={64}
      onScroll={(e) => {
        const top = Math.round(e.nativeEvent.contentOffset.y / STEP) * STEP;
        if (top !== view.top) setView((v) => ({ ...v, top }));
      }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      contentContainerStyle={{ paddingBottom: 40 }}>
      <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>{header?.(inset)}</View>
      <View style={{ height, marginHorizontal: inset }}>
        {placed.map((p) => {
          const top = p.y + headerHeight;
          const visible = top < view.top + view.height * 2 && top + p.height > view.top - view.height;
          return <View key={p.key} style={{ position: 'absolute', left: p.x, top: p.y, width: p.width, height: p.height }}>{render(p, visible)}</View>;
        })}
      </View>
      {footer}
    </ScrollView>
  );
}
