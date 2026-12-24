import { Stack } from 'expo-router';
import { Platform } from 'react-native';

const modal = { presentation: Platform.OS === 'web' ? 'card' : 'modal' } as const;

export function RootStack() {
  return (
    <Stack screenOptions={{ headerShadowVisible: false, headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Grafapp' }} />
      <Stack.Screen name="connect" options={modal} />
      <Stack.Screen name="add-card" options={modal} />
      <Stack.Screen name="card/[container]/[id]/[cardId]" options={modal} />
    </Stack>
  );
}
