import { type ReactNode, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { Button, IconButton, Text } from './basics';
import { Icon } from './icon';
import { radius, useTheme } from './theme';

/** A form sheet on iOS, a bottom sheet on Android phones, and a dialog on larger screens. */
export function Sheet({ title, visible, onClose, children, footer }: { title: string; visible: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const theme = useTheme();
  const header = (
    <View style={styles.header}>
      <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>{title}</Text>
      <IconButton icon="close" label="Close" onPress={onClose} />
    </View>
  );
  if (Platform.OS === 'ios') {
    return (
      <Modal visible={visible} onRequestClose={onClose} onDismiss={onClose} animationType="slide" presentationStyle="formSheet">
        <SafeAreaProvider>
          <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: theme.background }}>{header}{children}{footer}</SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    );
  }
  return (
    <Modal visible={visible} onRequestClose={onClose} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>
        <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
          <SafeAreaView edges={['bottom']} style={[styles.dialog, Platform.OS === 'android' && styles.bottom, { backgroundColor: theme.card }]}>{header}{children}{footer}</SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaProvider>
    </Modal>
  );
}

export interface Option {
  value: string;
  label: string;
  detail?: string;
}

interface SelectProps {
  title: string;
  visible: boolean;
  options: Option[];
  selected: string[];
  multiple?: boolean;
  /** A choice that can't be combined with others, such as All. */
  exclusive?: string;
  loading?: boolean;
  allowCustom?: boolean;
  onClose: () => void;
  onChange: (values: string[]) => void;
}

export function SelectSheet(props: SelectProps) {
  return props.visible ? <OpenSelect {...props} /> : null;
}

function OpenSelect({ title, options, selected, multiple, exclusive, loading, allowCustom, onClose, onChange }: SelectProps) {
  const theme = useTheme();
  const [filter, setFilter] = useState('');
  const [draft, setDraft] = useState(selected);
  const needle = filter.trim().toLowerCase();
  const matching = options.filter((o) => !needle || o.label.toLowerCase().includes(needle));
  const list = allowCustom && filter.trim() && !options.some((o) => o.value === filter.trim()) ? [{ value: filter.trim(), label: `Use “${filter.trim()}”` }, ...matching] : matching;

  const press = (value: string) => {
    if (!multiple) {
      onChange([value]);
      onClose();
    } else if (value === exclusive) setDraft([value]);
    else {
      const rest = draft.filter((v) => v !== exclusive);
      setDraft(rest.includes(value) ? rest.filter((v) => v !== value) : [...rest, value]);
    }
  };
  return (
    <Sheet title={title} visible onClose={onClose}
      footer={multiple && <View style={{ padding: 16 }}><Button label="Apply" disabled={draft.length === 0} onPress={() => { onChange(draft); onClose(); }} /></View>}>
      {(options.length > 8 || allowCustom) && <SearchField value={filter} onChange={setFilter} placeholder={allowCustom ? 'Search or type a value' : 'Search'} style={{ marginHorizontal: 16, marginBottom: 8 }} />}
      <FlatList
        data={list}
        style={{ flexShrink: 1 }}
        keyExtractor={(o) => o.value}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text muted style={{ padding: 24, textAlign: 'center' }}>{loading ? 'Loading choices' : 'Nothing matches'}</Text>}
        renderItem={({ item }) => {
          const on = (multiple ? draft : selected).includes(item.value);
          return (
            <Pressable onPress={() => press(item.value)} accessibilityRole={multiple ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} android_ripple={{ color: theme.fill }}
              style={(s) => [styles.option, ((s as any).hovered || (s.pressed && Platform.OS === 'ios')) && { backgroundColor: theme.fill }]}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1}>{item.label}</Text>
                {item.detail && <Text variant="small" muted numberOfLines={1}>{item.detail}</Text>}
              </View>
              {on && <Icon name="done" size={20} color={theme.accent} />}
            </Pressable>
          );
        }}
      />
    </Sheet>
  );
}

export function SearchField({ value, onChange, placeholder, style }: { value: string; onChange: (text: string) => void; placeholder: string; style?: object }) {
  const theme = useTheme();
  return (
    <View style={[styles.search, { backgroundColor: theme.fill, borderRadius: radius.control }, style]}>
      <Icon name="search" size={18} color={theme.textMuted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor={theme.textMuted} autoCapitalize="none" autoCorrect={false} clearButtonMode="while-editing"
        style={[{ flex: 1, height: 42, fontSize: 16, color: theme.text }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as object)]} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 10, paddingTop: 12, paddingBottom: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '92%', maxWidth: 440, maxHeight: '80%', borderRadius: 16, overflow: 'hidden', paddingBottom: 8 },
  bottom: { width: '100%', maxWidth: 640, marginTop: 'auto', borderRadius: 0, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 20, paddingVertical: 8 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
});
