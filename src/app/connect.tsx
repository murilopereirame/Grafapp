import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ScreenHeader } from '@/components/header-actions';
import { cloudUrl, type Connection, GrafanaClient, normalizeUrl } from '@/grafana/client';
import { confirmDelete } from '@/lib/confirm';
import { newId } from '@/lib/id';
import { queryClient } from '@/lib/queries';
import { useConnections } from '@/store/connections';
import { useViews } from '@/store/views';
import { Action, Choice, Field, Form, Section } from '@/ui/form';

const hostName = (url: string) => url.replace(/^https?:\/\//, '').replace(/\.grafana\.net$/, '').split(/[/:]/)[0];

export default function ConnectScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useConnections((s) => s.connections.find((c) => c.id === id));
  const saved = existing?.credentials;
  const [place, setPlace] = useState(existing && !existing.url.endsWith('.grafana.net') ? 'server' : 'cloud');
  const [address, setAddress] = useState(existing?.url ?? '');
  const [method, setMethod] = useState<string>(saved?.kind ?? 'token');
  const [token, setToken] = useState(saved?.kind === 'token' ? saved.token : '');
  const [username, setUsername] = useState(saved?.kind === 'basic' ? saved.username : '');
  const [password, setPassword] = useState(saved?.kind === 'basic' ? saved.password : '');
  const [org, setOrg] = useState(existing?.orgId ? String(existing.orgId) : '');
  const [name, setName] = useState(existing?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const cloud = place === 'cloud';
  const basic = !cloud && method === 'basic';
  const complete = address.trim() !== '' && (basic ? username.trim() !== '' && password !== '' : token.trim() !== '');

  const save = async () => {
    setBusy(true);
    setProblem('');
    const url = cloud ? cloudUrl(address) : normalizeUrl(address);
    const connection: Connection = {
      id: existing?.id ?? newId(),
      name: name.trim() || hostName(url),
      url,
      orgId: basic ? Number.parseInt(org, 10) || undefined : undefined,
      credentials: basic ? { kind: 'basic', username: username.trim(), password } : { kind: 'token', token: token.trim() },
    };
    try {
      await new GrafanaClient(connection).check();
      await useConnections.getState().save(connection);
      await queryClient.invalidateQueries();
      if (router.canGoBack()) router.back();
      else router.replace('/dashboards');
    } catch (error) {
      setProblem((error as Error).message);
      setBusy(false);
    }
  };
  const remove = (target: Connection) => confirmDelete(`Remove “${target.name}”?`, 'Its cards are removed from your views and widgets. Nothing changes in Grafana.', 'Remove', () => {
    void useConnections.getState().remove(target.id).then(() => {
      useViews.getState().forgetConnection(target.id);
      if (router.canGoBack()) router.back();
      else router.replace('/settings');
    });
  });

  return (
    <>
      <ScreenHeader sheet title={existing ? 'Edit connection' : 'Connect to Grafana'} />
      <Form>
        <Section title="Where it runs">
          <Choice label="Grafana" value={place} onChange={setPlace} options={[{ value: 'cloud', label: 'Grafana Cloud' }, { value: 'server', label: 'My own server' }]} />
          <Field key={place} label={cloud ? 'Stack name or address' : 'Address, like http://192.168.1.10:3000'} value={address} onChange={setAddress} keyboard="url" />
        </Section>
        <Section title="Sign in" footer={basic
          ? 'Your password is kept in this device’s secure storage.'
          : 'In Grafana, open Administration, Users and access, Service accounts. Add one with the Viewer role, then add a token to it and paste the token here. It is kept in this device’s secure storage.'}>
          {!cloud && <Choice label="Sign in with" value={method} onChange={setMethod} options={[{ value: 'token', label: 'Service account token' }, { value: 'basic', label: 'Username and password' }]} />}
          {!basic && <Field label="Service account token" value={token} onChange={setToken} secure />}
          {basic && <Field label="Username" value={username} onChange={setUsername} keyboard="plain" />}
          {basic && <Field label="Password" value={password} onChange={setPassword} secure />}
          {basic && <Field label="Organization ID (optional)" value={org} onChange={setOrg} keyboard="plain" />}
        </Section>
        <Section title="Name (optional)">
          <Field label="Shown in the app" value={name} onChange={setName} />
        </Section>
        <Section problem={problem || undefined}>
          <Action label={busy ? 'Checking the connection' : existing ? 'Save' : 'Connect'} disabled={busy || !complete} onPress={() => void save()} />
        </Section>
        {existing && <Section><Action label="Remove connection" destructive onPress={() => remove(existing)} /></Section>}
      </Form>
    </>
  );
}
