import { ScrollView } from 'react-native';

import { useConnections } from '@/store/connections';
import { Chip } from '@/ui/basics';

/** Lets the person pick which Grafana to look at, once there's more than one. */
export function ConnectionSwitcher() {
  const { connections, activeId, setActive } = useConnections();
  if (connections.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {connections.map((c) => <Chip key={c.id} label={c.name} icon={/\.grafana\.net$/.test(c.url) ? 'cloud' : 'server'} selected={c.id === activeId} onPress={() => setActive(c.id)} />)}
    </ScrollView>
  );
}
