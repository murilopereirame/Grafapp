import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';

import { GrafanaError } from '@/grafana/client';
import { useConnections } from '@/store/connections';
import { Message } from '@/ui/basics';
import { useTheme } from '@/ui/theme';

/** Centres a message in the space under the header. */
export function Centered({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ flexGrow: 1 }}>{children}</ScrollView>;
}

/** Shows how to get started until there's a Grafana to read from. */
export function RequireConnection({ children }: { children: ReactNode }) {
  const connected = useConnections((s) => s.connections.length > 0);
  if (connected) return children;
  return (
    <Centered>
      <Message icon="server" title="Connect to Grafana" detail="Use your Grafana Cloud stack or your own server. The app only reads from it." action="Connect" onAction={() => router.push('/connect')} />
    </Centered>
  );
}

export function LoadError({ error, connectionId, onRetry }: { error: Error; connectionId?: string | null; onRetry: () => void }) {
  const signIn = error instanceof GrafanaError && error.kind === 'auth' && connectionId;
  return (
    <Centered>
      <Message icon={error instanceof GrafanaError && ['network', 'timeout'].includes(error.kind) ? 'offline' : 'warning'} title="Couldn't load this" detail={error.message}
        action={signIn ? 'Update sign-in' : 'Try again'} onAction={signIn ? () => router.push({ pathname: '/connect', params: { id: connectionId } }) : onRetry} />
    </Centered>
  );
}
