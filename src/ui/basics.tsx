import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, type PressableProps, type StyleProp, StyleSheet, Text as RNText, type TextProps, View, type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from './icon';
import { radius, useTheme } from './theme';

const variants = {
  title: { fontSize: 22, fontWeight: '700' },
  heading: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15 },
  label: { fontSize: 13, fontWeight: '500' },
  small: { fontSize: 12 },
} as const;

export function Text({ variant = 'body', muted, style, ...props }: TextProps & { variant?: keyof typeof variants; muted?: boolean }) {
  const theme = useTheme();
  return <RNText {...props} style={[{ color: muted ? theme.textMuted : theme.text }, variants[variant], style]} />;
}

export const hasGlass = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

/** Liquid Glass for floating controls on iOS 26, a tonal surface everywhere else. */
export function ControlSurface({ children, style, selected }: { children: ReactNode; style?: StyleProp<ViewStyle>; selected?: boolean }) {
  const theme = useTheme();
  if (hasGlass) {
    return <GlassView isInteractive glassEffectStyle="regular" tintColor={selected ? (theme.accent as string) : undefined} style={style}>{children}</GlassView>;
  }
  return <View style={[{ backgroundColor: selected ? theme.accentSoft : theme.fill }, style]}>{children}</View>;
}

export function Chip({ label, icon, trailing, selected, onPress, accessibilityLabel }: {
  label: string; icon?: IconName; trailing?: IconName; selected?: boolean; onPress: () => void; accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const color = selected ? (hasGlass ? theme.onAccent : theme.onAccentSoft) : theme.text;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={accessibilityLabel ?? label} hitSlop={6} style={({ pressed }) => pressed && !hasGlass && styles.pressed}>
      <ControlSurface selected={selected} style={[styles.chip, { borderRadius: radius.control }]}>
        {icon && <Icon name={icon} size={16} color={color} />}
        <Text variant="label" numberOfLines={1} style={{ color, maxWidth: 220 }}>{label}</Text>
        {trailing && <Icon name={trailing} size={14} color={color} />}
      </ControlSurface>
    </Pressable>
  );
}

export function IconButton({ icon, label, color, size = 22, ...props }: PressableProps & { icon: IconName; label: string; color?: Parameters<typeof Icon>[0]['color']; size?: number }) {
  const theme = useTheme();
  return (
    <Pressable
      {...props}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      android_ripple={{ color: theme.fill, borderless: true, radius: 22 }}
      // @ts-expect-error `title` shows a tooltip on desktop.
      title={Platform.OS === 'web' ? label : undefined}
      style={(state) => [styles.iconButton, props.disabled && { opacity: 0.35 }, state.pressed && Platform.OS !== 'android' && styles.pressed, (state as any).hovered && { backgroundColor: theme.fill }]}>
      <Icon name={icon} size={size} color={color ?? theme.text} />
    </Pressable>
  );
}

export function Button({ label, icon, onPress, secondary, busy, disabled }: { label: string; icon?: IconName; onPress: () => void; secondary?: boolean; busy?: boolean; disabled?: boolean }) {
  const theme = useTheme();
  const color = secondary ? theme.onAccentSoft : theme.onAccent;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityRole="button"
      accessibilityState={{ busy, disabled }}
      android_ripple={{ color: theme.fill }}
      style={({ pressed }) => [styles.button, { backgroundColor: secondary ? theme.accentSoft : theme.accent, opacity: disabled ? 0.45 : pressed && Platform.OS !== 'android' ? 0.8 : 1 }]}>
      {busy ? <ActivityIndicator size="small" color={color} /> : icon && <Icon name={icon} size={18} color={color} />}
      <RNText style={{ color, fontSize: 15, fontWeight: '600' }}>{label}</RNText>
    </Pressable>
  );
}

/** A centred explanation with a way forward, for empty and failed screens. */
export function Message({ icon, title, detail, action, onAction, children }: { icon: IconName; title: string; detail?: string; action?: string; onAction?: () => void; children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.message}>
      <Icon name={icon} size={36} color={theme.textMuted} />
      <Text variant="heading" style={styles.center}>{title}</Text>
      {detail && <Text muted style={styles.center}>{detail}</Text>}
      {action && onAction && <View style={{ marginTop: 8 }}><Button label={action} onPress={onAction} /></View>}
      {children}
    </View>
  );
}

export function Loading({ label = 'Loading' }: { label?: string }) {
  const theme = useTheme();
  return <View style={styles.message} accessibilityLabel={label}><ActivityIndicator color={theme.textMuted} /></View>;
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 36 },
  pressed: { opacity: 0.6 },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  button: { flexDirection: 'row', gap: 8, minHeight: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 32, maxWidth: 440, alignSelf: 'center' },
  center: { textAlign: 'center' },
});
