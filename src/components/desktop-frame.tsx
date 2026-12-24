import { router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { HOME, useViews } from '@/store/views';
import { Text } from '@/ui/basics';
import { Icon, type IconName } from '@/ui/icon';
import { useTheme } from '@/ui/theme';

import { SECTIONS } from './sections';

/** Navigation for desktop windows: a sidebar when wide, a rail when narrow, a bottom bar when phone-sized. */
export function DesktopFrame({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const path = usePathname();
  const views = useViews((s) => s.views);
  const mode = width >= 1000 ? 'sidebar' : width >= 600 ? 'rail' : 'bar';

  const active = (href: string) => {
    if (href === '/') return path === '/';
    if (href === '/dashboards') return /^\/(dashboards|dashboard|panel)(\/|$)/.test(path);
    if (href === '/settings') return /^\/(settings|connect|widgets)(\/|$)/.test(path);
    return path === href;
  };
  const item = (key: string, href: string, title: string, icon: IconName) => (
    <Pressable key={key} onPress={() => router.navigate(href as '/')} role="link" aria-current={active(href) ? 'page' : undefined} accessibilityLabel={title}
      style={(s) => [mode === 'sidebar' ? styles.item : styles.compact, mode === 'bar' && { flex: 1 }, active(href) ? { backgroundColor: theme.accentSoft } : (s as any).hovered && { backgroundColor: theme.fill }]}>
      <Icon name={icon} size={22} color={active(href) ? theme.onAccentSoft : theme.textMuted} />
      <Text variant={mode === 'sidebar' ? 'body' : 'small'} numberOfLines={1} style={{ color: active(href) ? theme.onAccentSoft : theme.text, fontWeight: active(href) ? '600' : '400' }}>{title}</Text>
    </Pressable>
  );
  const sections = SECTIONS.map((s) => item(s.name, s.href as string, s.title, s.icon));

  if (mode === 'bar') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View style={{ flex: 1 }}>{children}</View>
        <View role="navigation" style={[styles.bar, { borderTopColor: theme.border, backgroundColor: theme.card }]}>{sections}</View>
      </View>
    );
  }
  const custom = views.filter((v) => v.id !== HOME);
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: theme.background }}>
      <View role="navigation" style={{ width: mode === 'sidebar' ? 232 : 92, borderRightWidth: 1, borderRightColor: theme.border, backgroundColor: theme.card }}>
        <ScrollView contentContainerStyle={{ padding: mode === 'sidebar' ? 12 : 6, gap: 2 }}>
          {mode === 'sidebar' && <Text variant="heading" style={{ paddingHorizontal: 12, paddingVertical: 12 }}>Grafapp</Text>}
          {sections}
          {mode === 'sidebar' && custom.length > 0 && <Text variant="small" muted style={{ paddingHorizontal: 12, paddingTop: 20, paddingBottom: 6 }}>Your views</Text>}
          {mode === 'sidebar' && custom.map((v) => item(v.id, `/view/${v.id}`, v.name, 'views'))}
        </ScrollView>
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 44, paddingHorizontal: 12, borderRadius: 10 },
  compact: { alignItems: 'center', justifyContent: 'center', gap: 2, height: 58, borderRadius: 10, paddingHorizontal: 2 },
  bar: { flexDirection: 'row', borderTopWidth: 1, padding: 4 },
});
