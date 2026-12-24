import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { Button } from '@/ui/basics';
import { Sheet } from '@/ui/sheet';
import { radius, useTheme } from '@/ui/theme';

/** Asks for a name. Mount it only while it's needed. */
export function NameSheet({ title, initial = '', action, onClose, onSubmit }: { title: string; initial?: string; action: string; onClose: () => void; onSubmit: (name: string) => void }) {
  const theme = useTheme();
  const [name, setName] = useState(initial);
  const submit = () => {
    if (!name.trim()) return;
    onClose();
    onSubmit(name.trim());
  };
  return (
    <Sheet title={title} visible onClose={onClose}>
      <View style={{ padding: 20, paddingTop: 8, gap: 16 }}>
        <TextInput value={name} onChangeText={setName} onSubmitEditing={submit} autoFocus placeholder="Name" placeholderTextColor={theme.textMuted} accessibilityLabel="Name" returnKeyType="done"
          style={[{ height: 48, paddingHorizontal: 14, borderRadius: radius.control, fontSize: 16, color: theme.text, backgroundColor: theme.fill }, Platform.OS === 'web' && ({ outlineColor: theme.accent } as object)]} />
        <Button label={action} disabled={!name.trim()} onPress={submit} />
      </View>
    </Sheet>
  );
}
