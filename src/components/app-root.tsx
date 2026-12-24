import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, SplashScreen, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useEffect, useState } from 'react';

import { queryClient } from '@/lib/queries';
import { useConnections } from '@/store/connections';
import { viewsLoaded } from '@/store/views';
import { AppThemeProvider, useTheme } from '@/ui/theme';
import { startWidgetUpdates } from '@/widgets/updates';

void SplashScreen.preventAutoHideAsync();

/** Loads saved data and provides everything the screens need. */
export function AppRoot({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void Promise.all([useConnections.getState().load(), viewsLoaded()]).then(() => {
      setReady(true);
      void SplashScreen.hideAsync();
      startWidgetUpdates();
    });
  }, []);
  if (!ready) return null;
  return (
    <QueryClientProvider client={queryClient}>
      <AppThemeProvider><Navigation>{children}</Navigation></AppThemeProvider>
    </QueryClientProvider>
  );
}

function Navigation({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const base = theme.dark ? DarkTheme : DefaultTheme;
  const colors = {
    primary: theme.accent as string, background: theme.background as string, card: theme.background as string,
    text: theme.text as string, border: theme.border as string, notification: theme.danger as string,
  };
  return (
    <ThemeProvider value={{ ...base, colors }}>
      <StatusBar style="auto" />
      {children}
    </ThemeProvider>
  );
}
