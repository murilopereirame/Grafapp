import Constants from 'expo-constants';
import { router } from 'expo-router';

import { ScreenHeader } from '@/components/header-actions';
import { useConnections } from '@/store/connections';
import { useViews } from '@/store/views';
import { Action, Form, Link, Section } from '@/ui/form';
import { isWeb } from '@/ui/theme';

export default function SettingsScreen() {
  const { connections, activeId } = useConnections();
  const widgets = useViews((s) => s.widgets.length);
  return (
    <>
      <ScreenHeader title="Settings" />
      <Form>
        <Section title="Grafana" footer="You can connect several instances and mix their panels in one view.">
          {connections.map((c) => (
            <Link key={c.id} label={c.name} detail={`${c.url.replace(/^https?:\/\//, '')}${connections.length > 1 && c.id === activeId ? ', in use' : ''}`}
              onPress={() => router.push({ pathname: '/connect', params: { id: c.id } })} />
          ))}
          <Action label="Add connection" onPress={() => router.push('/connect')} />
        </Section>
        {!isWeb && (
          <Section title="Home screen">
            <Link label="Widgets" detail={widgets === 0 ? 'Choose what they show' : `${widgets} set up`} onPress={() => router.push('/widgets')} />
          </Section>
        )}
        <Section title="About">
          <Link label="Version" detail={Constants.expoConfig?.version ?? ''} />
        </Section>
      </Form>
    </>
  );
}
