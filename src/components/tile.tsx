import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/basics';
import { Icon } from '@/ui/icon';
import { radius, useTheme } from '@/ui/theme';

const PADDING = 14;
const HEADER = 24;

/** The space inside a tile that its content can use. */
export const tileContent = (width: number, height: number) => ({ width: Math.max(0, width - PADDING * 2), height: Math.max(0, height - PADDING * 2 - HEADER) });

export function Tile({ title, width, height, busy, warning, onPress, children, toolbar }: {
  title: string; width: number; height: number; busy?: boolean; warning?: string; onPress?: () => void; children: ReactNode; toolbar?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.tile, { width, height, backgroundColor: theme.card, borderRadius: radius.card }]}>
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={title || 'Panel'} accessibilityHint={onPress ? 'Opens this panel' : undefined}
        android_ripple={{ color: theme.fill }} style={(s) => [styles.header, Platform.OS !== 'android' && (s as any).hovered && { opacity: 0.75 }]}>
        <Text variant="label" muted={!toolbar} numberOfLines={1} style={{ flex: 1 }}>{title}</Text>
        {warning && <Icon name="warning" size={16} color="#FF9830" />}
        {busy && <ActivityIndicator size="small" color={theme.textMuted} style={{ transform: [{ scale: 0.7 }] }} />}
      </Pressable>
      <View style={styles.body} pointerEvents={toolbar ? 'none' : 'auto'}>{children}</View>
      {toolbar && <View style={[styles.toolbar, { backgroundColor: theme.card }]}>{toolbar}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { overflow: 'hidden', borderCurve: 'continuous' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, height: PADDING + HEADER, paddingTop: PADDING - 4, paddingBottom: 4, paddingHorizontal: PADDING },
  body: { flex: 1, paddingHorizontal: PADDING, paddingBottom: PADDING },
  toolbar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', paddingVertical: 2 },
});
