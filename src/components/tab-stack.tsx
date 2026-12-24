import { Stack } from 'expo-router';
import { Platform } from 'react-native';

export function TabStack() {
  return <Stack screenOptions={{ headerLargeTitle: Platform.OS === 'ios', headerTransparent: Platform.OS === 'ios', headerShadowVisible: false }} />;
}
