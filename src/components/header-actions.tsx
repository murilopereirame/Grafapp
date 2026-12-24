import { router, Stack } from 'expo-router';
import { Platform, View } from 'react-native';

import { IconButton } from '@/ui/basics';
import { type IconName, symbols } from '@/ui/icon';

export interface HeaderAction {
  icon: IconName;
  label: string;
  onPress: () => void;
  hidden?: boolean;
}

/** Sets the screen's title and actions. On iOS they are real bar buttons, which the system draws in Liquid Glass. Sheets get a close button there, since iOS gives them no back button. */
export function ScreenHeader({ title, actions = [], sheet }: { title: string; actions?: HeaderAction[]; sheet?: boolean }) {
  const visible = actions.filter((a) => !a.hidden);
  if (Platform.OS === 'ios') {
    return (
      <>
        <Stack.Screen options={{ title }} />
        {sheet && (
          <Stack.Toolbar placement="left">
            <Stack.Toolbar.Button icon={symbols.close.ios} accessibilityLabel="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          </Stack.Toolbar>
        )}
        <Stack.Toolbar placement="right">
          {visible.map((a) => <Stack.Toolbar.Button key={a.label} icon={symbols[a.icon].ios} accessibilityLabel={a.label} onPress={a.onPress} />)}
        </Stack.Toolbar>
      </>
    );
  }
  return (
    <Stack.Screen options={{
      title,
      headerRight: visible.length === 0 ? undefined : () => (
        <View style={{ flexDirection: 'row', gap: 4, marginRight: Platform.OS === 'web' ? 12 : 0 }}>
          {visible.map((a) => <IconButton key={a.label} icon={a.icon} label={a.label} onPress={a.onPress} />)}
        </View>
      ),
    }} />
  );
}
