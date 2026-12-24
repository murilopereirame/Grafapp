import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import { type Connection, type Credentials, GrafanaClient } from '@/grafana/client';
import { secrets } from '@/lib/secrets';

const KEY = 'grafapp.connections';
const secretKey = (id: string) => `grafapp.credentials.${id}`;

type Saved = Omit<Connection, 'credentials'>;

interface ConnectionState {
  ready: boolean;
  connections: Connection[];
  activeId: string | null;
  load(): Promise<void>;
  save(connection: Connection): Promise<void>;
  remove(id: string): Promise<void>;
  setActive(id: string): void;
}

const clients = new Map<string, GrafanaClient>();
let loading: Promise<void> | null = null;

const persist = ({ connections, activeId }: Pick<ConnectionState, 'connections' | 'activeId'>) =>
  AsyncStorage.setItem(KEY, JSON.stringify({ activeId, connections: connections.map(({ credentials: _credentials, ...saved }): Saved => saved) }));

export const useConnections = create<ConnectionState>((set, get) => ({
  ready: false,
  connections: [],
  activeId: null,

  load() {
    loading ??= (async () => {
      let saved: { activeId: string | null; connections: Saved[] } = { activeId: null, connections: [] };
      try {
        saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') ?? saved;
      } catch {
        // Unreadable data is treated as a first launch.
      }
      const connections = await Promise.all(saved.connections.map(async (c): Promise<Connection> => {
        const raw = await secrets.get(secretKey(c.id)).catch(() => null);
        // A missing secret keeps the connection, so the person only has to type the token again.
        return { ...c, credentials: raw ? (JSON.parse(raw) as Credentials) : { kind: 'token', token: '' } };
      }));
      const activeId = connections.some((c) => c.id === saved.activeId) ? saved.activeId : (connections[0]?.id ?? null);
      set({ connections, activeId, ready: true });
    })();
    return loading;
  },

  async save(connection) {
    await secrets.set(secretKey(connection.id), JSON.stringify(connection.credentials));
    clients.delete(connection.id);
    const others = get().connections.filter((c) => c.id !== connection.id);
    const index = get().connections.findIndex((c) => c.id === connection.id);
    others.splice(index === -1 ? others.length : index, 0, connection);
    set({ connections: others, activeId: connection.id });
    await persist(get());
  },

  async remove(id) {
    await secrets.remove(secretKey(id)).catch(() => {});
    clients.delete(id);
    const connections = get().connections.filter((c) => c.id !== id);
    set({ connections, activeId: get().activeId === id ? (connections[0]?.id ?? null) : get().activeId });
    await persist(get());
  },

  setActive(id) {
    set({ activeId: id });
    void persist(get());
  },
}));

export function clientFor(id: string | null | undefined): GrafanaClient | null {
  if (!id) return null;
  const connection = useConnections.getState().connections.find((c) => c.id === id);
  if (!connection) return null;
  let client = clients.get(id);
  if (!client || client.connection !== connection) {
    client = new GrafanaClient(connection);
    clients.set(id, client);
  }
  return client;
}

/** Subscribes to one connection's client. Defaults to the active connection. */
export function useClient(id?: string | null): GrafanaClient | null {
  const resolved = useConnections((s) => id ?? s.activeId);
  useConnections((s) => s.connections);
  return clientFor(resolved);
}
