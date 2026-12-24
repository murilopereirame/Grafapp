import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export const tick = () => {
  if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {});
};
