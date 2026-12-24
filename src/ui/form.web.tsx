import { Children, type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Text } from './basics';
import type { ActionProps, ChoiceProps, FieldProps, LinkProps, SectionProps, ToggleProps } from './form-types';
import { Icon } from './icon';
import { SelectSheet } from './sheet';
import { useTheme } from './theme';

export function Form({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentContainerStyle={styles.form}>{children}</ScrollView>;
}

export function Section({ title, footer, problem, children }: SectionProps) {
  const theme = useTheme();
  const rows = Children.toArray(children);
  return (
    <View style={{ gap: 8 }}>
      {title && <Text variant="heading">{title}</Text>}
      <View style={[styles.group, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {rows.map((row, i) => <View key={i} style={i > 0 && { borderTopWidth: 1, borderTopColor: theme.border }}>{row}</View>)}
      </View>
      {problem && <Text variant="label" role="alert" style={{ color: theme.danger, lineHeight: 19 }}>{problem}</Text>}
      {footer && <Text variant="label" muted style={{ fontWeight: '400', lineHeight: 19 }}>{footer}</Text>}
    </View>
  );
}

export function Field({ label, value, onChange, secure }: FieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, focused && { boxShadow: `inset 0 0 0 2px ${theme.accent as string}` }]}>
      <Text variant="small" muted>{label}</Text>
      <TextInput defaultValue={value} onChangeText={onChange} accessibilityLabel={label} secureTextEntry={secure} autoCapitalize="none" autoCorrect={false}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} style={[{ color: theme.text, fontSize: 15, height: 26 }, { outlineStyle: 'none' } as object]} />
    </View>
  );
}

const useRow = () => {
  const theme = useTheme();
  return (s: { pressed: boolean }) => [styles.row, ((s as any).hovered || s.pressed || (s as any).focused) && { backgroundColor: theme.fill }];
};

export function Choice({ label, value, options, onChange }: ChoiceProps) {
  const theme = useTheme();
  const row = useRow();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={row} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={{ flex: 1 }}>{label}</Text>
        <Text muted numberOfLines={1} style={{ flexShrink: 1 }}>{options.find((o) => o.value === value)?.label ?? value}</Text>
        <Icon name="down" size={18} color={theme.textMuted} />
      </Pressable>
      <SelectSheet title={label} visible={open} options={options} selected={[value]} onClose={() => setOpen(false)} onChange={([v]) => onChange(v)} />
    </>
  );
}

export function Toggle({ label, value, onChange }: ToggleProps) {
  const theme = useTheme();
  const row = useRow();
  return (
    <Pressable onPress={() => onChange(!value)} style={row} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <Text style={{ flex: 1 }}>{label}</Text>
      <View style={[styles.track, { backgroundColor: value ? theme.accent : theme.fill, borderColor: theme.border }]}>
        <View style={[styles.thumb, { backgroundColor: value ? theme.onAccent : theme.textMuted, marginLeft: value ? 18 : 0 }]} />
      </View>
    </Pressable>
  );
}

export function Link({ label, detail, onPress }: LinkProps) {
  const theme = useTheme();
  const row = useRow();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={row} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1}>{label}</Text>
        {detail ? <Text variant="label" muted numberOfLines={2} style={{ fontWeight: '400' }}>{detail}</Text> : null}
      </View>
      {onPress && <Icon name="forward" size={18} color={theme.textMuted} />}
    </Pressable>
  );
}

export function Action({ label, destructive, disabled, onPress }: ActionProps) {
  const theme = useTheme();
  const row = useRow();
  return (
    <Pressable onPress={onPress} disabled={disabled} style={row} accessibilityRole="button" accessibilityState={{ disabled }}>
      <Text style={{ color: disabled ? theme.textMuted : destructive ? theme.danger : theme.accent, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  form: { padding: 24, gap: 28, width: '100%', maxWidth: 680, alignSelf: 'center' },
  group: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  field: { paddingHorizontal: 16, paddingVertical: 8, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, paddingHorizontal: 16, paddingVertical: 8 },
  track: { width: 42, height: 24, borderRadius: 12, borderWidth: 1, padding: 2 },
  thumb: { width: 18, height: 18, borderRadius: 9 },
});
