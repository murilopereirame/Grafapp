import { Stack } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Platform } from 'react-native';

import { SearchField } from '@/ui/sheet';

/** The system search bar on iOS, a search field in the list everywhere else. */
export function useSearch(placeholder: string): { query: string; field: ReactNode } {
  const [query, setQuery] = useState('');
  const field = Platform.OS === 'ios'
    ? <Stack.Screen options={{ headerSearchBarOptions: { placeholder, hideWhenScrolling: false, onChangeText: (e) => setQuery(e.nativeEvent.text), onCancelButtonPress: () => setQuery('') } }} />
    : <SearchField value={query} onChange={setQuery} placeholder={placeholder} />;
  return { query, field };
}
