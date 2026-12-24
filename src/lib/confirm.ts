import { Alert, Platform } from 'react-native';

/** Asks before something is deleted. */
export function confirmDelete(title: string, detail: string, action: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${detail}`)) onConfirm();
    return;
  }
  Alert.alert(title, detail, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: onConfirm }]);
}
