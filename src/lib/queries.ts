import { focusManager, keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { AppState, Platform } from 'react-native';

import { GrafanaError } from '@/grafana/client';
import { runPanel, STATIC_PANELS, variableOptions } from '@/grafana/query';
import { parseDuration } from '@/grafana/time';
import type { Dashboard, DashboardVariable, Panel, TimeRange, Variables } from '@/grafana/types';
import { useClient } from '@/store/connections';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (count, error) => count < 1 && !(error instanceof GrafanaError && ['auth', 'forbidden', 'missing', 'notGrafana'].includes(error.kind)),
    },
  },
});

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
}

/** Refreshing only makes sense for the screen being looked at. */
const useLive = (interval: number | false) => (useIsFocused() ? interval : false);

export const refreshInterval = (dashboard?: Dashboard): number => {
  const saved = typeof dashboard?.refresh === 'string' ? parseDuration(dashboard.refresh) : null;
  return saved ? Math.max(saved, 10_000) : 60_000;
};

export function useDashboards(connectionId?: string | null) {
  const client = useClient(connectionId);
  return useQuery({ queryKey: ['dashboards', client?.connection.id, client?.connection.url], queryFn: () => client!.search(), enabled: !!client });
}

export function useDashboard(connectionId: string | null | undefined, uid: string | undefined) {
  const client = useClient(connectionId);
  return useQuery({
    queryKey: ['dashboard', client?.connection.id, client?.connection.url, uid],
    queryFn: () => client!.dashboard(uid!),
    enabled: !!client && !!uid,
    staleTime: 60_000,
  });
}

export function useAlertRules(connectionId?: string | null) {
  const client = useClient(connectionId);
  const refetchInterval = useLive(30_000);
  return useQuery({ queryKey: ['alerts', client?.connection.id, client?.connection.url], queryFn: () => client!.alertRules(), enabled: !!client, refetchInterval });
}

export function usePanelData(input: {
  connectionId?: string | null; dashboard?: Dashboard; panel?: Panel; range: TimeRange; variables: Variables; width: number; enabled?: boolean;
}) {
  const { connectionId, dashboard, panel, range, variables, enabled = true } = input;
  const client = useClient(connectionId);
  // Rounded so that small layout changes don't run every query again.
  const maxDataPoints = Math.min(1200, Math.max(100, Math.ceil(input.width / 100) * 100));
  const refetchInterval = useLive(refreshInterval(dashboard));
  return useQuery({
    queryKey: ['panel', client?.connection.id, client?.connection.url, dashboard?.uid, panel, range, variables, maxDataPoints],
    queryFn: () => runPanel({ client: client!, dashboard: dashboard!, panel: panel!, range, variables, maxDataPoints }),
    enabled: enabled && !!client && !!dashboard && !!panel && !STATIC_PANELS.has(panel.type) && input.width > 0,
    refetchInterval,
    placeholderData: keepPreviousData,
  });
}

export function useVariableOptions(connectionId: string | null | undefined, definition: DashboardVariable | null, variables: Variables, definitions: DashboardVariable[], range: TimeRange) {
  const client = useClient(connectionId);
  return useQuery({
    queryKey: ['variable', client?.connection.id, definition?.name, definition?.query, variables, range],
    queryFn: () => variableOptions(client!, definition!, variables, definitions, range),
    enabled: !!client && !!definition,
  });
}
