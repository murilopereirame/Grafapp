import type { ReactNode } from 'react';
import { type ColorValue, Platform, Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/ui/basics';
import { Icon, type IconName } from '@/ui/icon';
import { radius, useTheme } from '@/ui/theme';

export function ListRow({ title, detail, icon, iconColor, first, last, onPress, trailing }: {
  title: string; detail?: string; icon: IconName; iconColor?: ColorValue; first: boolean; last: boolean; onPress?: () => void; trailing?: ReactNode;
}) {
  const theme = useTheme();
  const corners = { borderTopLeftRadius: first ? radius.card : 0, borderTopRightRadius: first ? radius.card : 0, borderBottomLeftRadius: last ? radius.card : 0, borderBottomRightRadius: last ? radius.card : 0 };
  return (
    <View style={[{ backgroundColor: theme.card, overflow: 'hidden', borderCurve: 'continuous' }, corners]}>
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={detail ? `${title}, ${detail}` : title} android_ripple={{ color: theme.fill }}
        style={(s) => [styles.row, ((s as any).hovered || (s.pressed && Platform.OS === 'ios')) && { backgroundColor: theme.fill }]}>
        <Icon name={icon} size={22} color={iconColor ?? theme.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={{ fontSize: 16 }}>{title}</Text>
          {!!detail && <Text variant="label" muted numberOfLines={2} style={{ fontWeight: '400' }}>{detail}</Text>}
        </View>
        {trailing}
        {onPress && <Icon name="forward" size={16} color={theme.textMuted} />}
      </Pressable>
      {!last && <View style={{ height: StyleSheet.hairlineWidth, marginLeft: 52, backgroundColor: theme.border }} />}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 } });
