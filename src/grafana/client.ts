import { send } from './http';
import type {
  AlertRule, Dashboard, DashboardVariable, DataSourceInfo, DataSourceRef, FrontendSettings, Panel, SearchHit,
} from './types';

export type Credentials = { kind: 'token'; token: string } | { kind: 'basic'; username: string; password: string };

export interface Connection {
  id: string;
  name: string;
  url: string;
  orgId?: number;
  credentials: Credentials;
}

export type ErrorKind = 'network' | 'timeout' | 'auth' | 'forbidden' | 'missing' | 'notGrafana' | 'server';

export class GrafanaError extends Error {
  constructor(readonly kind: ErrorKind, message: string, readonly status?: number) {
    super(message);
    this.name = 'GrafanaError';
  }
}

const isCloudHost = (url: string) => /\.grafana(-ops|-dev)?\.net$/i.test(hostOf(url));

function hostOf(url: string): string {
  return /^https?:\/\/([^/:?#]+)/i.exec(url)?.[1] ?? '';
}

/** Cleans up a typed address. Private hosts default to http, everything else to https. */
export function normalizeUrl(input: string): string {
  let url = input.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) {
    const host = url.split(/[/:]/)[0];
    const local = host === 'localhost' || /\.(local|lan|home|internal)$/i.test(host) || !host.includes('.') ||
      /^(10|127)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host);
    url = `${local ? 'http' : 'https'}://${url}`;
  }
  return url.replace(/[?#].*$/, '').replace(/\/(login|d|dashboards|explore|alerting)(\/.*)?$/, '').replace(/\/+$/, '');
}

/** Turns `mystack`, `mystack.grafana.net`, or a full link into the stack's URL. */
export function cloudUrl(stack: string): string {
  const value = stack.trim().replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
  if (!value) return '';
  return `https://${value.includes('.') ? value : `${value}.grafana.net`}`;
}

/** btoa over UTF-8, since passwords can hold any character. */
function base64(text: string): string {
  let binary = '';
  for (const part of encodeURIComponent(text).split(/(%[0-9A-F]{2})/)) {
    binary += /^%[0-9A-F]{2}$/.test(part) ? String.fromCharCode(parseInt(part.slice(1), 16)) : part;
  }
  return btoa(binary);
}

export class GrafanaClient {
  private settingsPromise?: Promise<FrontendSettings>;
  private libraryPanels = new Map<string, Promise<Panel | null>>();

  constructor(readonly connection: Connection) {}

  authHeaders(): Record<string, string> {
    const { credentials, orgId } = this.connection;
    return {
      Authorization: credentials.kind === 'token' ? `Bearer ${credentials.token}` : `Basic ${base64(`${credentials.username}:${credentials.password}`)}`,
      ...(orgId ? { 'X-Grafana-Org-Id': String(orgId) } : {}),
    };
  }

  async request<T>(method: 'GET' | 'POST', path: string, body?: unknown, accept: number[] = []): Promise<T> {
    let response;
    try {
      response = await send({
        method,
        url: this.connection.url + path,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...this.authHeaders() },
        body: body === undefined ? undefined : JSON.stringify(body),
        timeoutMs: 30_000,
      });
    } catch (error) {
      if (/timeout/i.test(String(error))) throw new GrafanaError('timeout', `${this.connection.name} took too long to answer.`);
      throw new GrafanaError('network', `Can't reach ${hostOf(this.connection.url) || this.connection.url}. Check the address and that this device is on the right network or VPN.`);
    }

    let json: any;
    try {
      json = response.body ? JSON.parse(response.body) : null;
    } catch {
      if (response.status < 400 || response.contentType.includes('html')) {
        throw new GrafanaError('notGrafana', response.status >= 500
          ? `The server answered with error ${response.status}.`
          : 'This address answered with a web page instead of the Grafana API. A login proxy may be in front of it.', response.status);
      }
    }
    if (response.status < 400 || accept.includes(response.status)) return json as T;

    const detail = typeof json?.message === 'string' ? json.message : undefined;
    switch (response.status) {
      case 401:
        throw new GrafanaError('auth', this.connection.credentials.kind === 'token'
          ? 'Grafana rejected this token. It may be mistyped, expired, or from another instance.'
          : 'Grafana rejected this username and password.', 401);
      case 403:
        throw new GrafanaError('forbidden', detail ?? "This account isn't allowed to see this.", 403);
      case 404:
        throw new GrafanaError('missing', detail ?? 'Not found.', 404);
      default:
        throw new GrafanaError('server', detail ?? `Grafana answered with error ${response.status}.`, response.status);
    }
  }

  /** Checks the address and credentials. Resolves to what the app shows after connecting. */
  async check(): Promise<{ version?: string; organization: string }> {
    const org = await this.request<{ name?: string }>('GET', '/api/org').catch((error) => {
      // Restricted tokens can lack org access and still read dashboards.
      if (error instanceof GrafanaError && error.kind === 'forbidden') return { name: undefined };
      throw error;
    });
    await this.request('GET', '/api/search?type=dash-db&limit=1');
    const settings = await this.settings().catch(() => null);
    return { version: settings?.version, organization: org?.name ?? '' };
  }

  settings(): Promise<FrontendSettings> {
    this.settingsPromise ??= this.request<any>('GET', '/api/frontend/settings').then(
      (raw): FrontendSettings => ({
        namespace: raw?.namespace,
        version: raw?.buildInfo?.version,
        rendererAvailable: !!raw?.rendererAvailable,
        dataSources: Object.values<any>(raw?.datasources ?? {}).map((d): DataSourceInfo => ({
          uid: d.uid, name: d.name, type: d.type, isDefault: d.isDefault || d.name === raw.defaultDatasource,
        })),
      }),
      (error) => {
        this.settingsPromise = undefined;
        throw error;
      },
    );
    return this.settingsPromise;
  }

  async search(): Promise<SearchHit[]> {
    const all: SearchHit[] = [];
    for (let page = 1; page <= 20; page++) {
      const hits = await this.request<any[]>('GET', `/api/search?type=dash-db&limit=1000&page=${page}`);
      all.push(...hits.map((h): SearchHit => ({
        uid: h.uid, title: h.title, tags: h.tags ?? [], isStarred: !!h.isStarred, folderUid: h.folderUid, folderTitle: h.folderTitle, url: h.url,
      })));
      if (hits.length < 1000) break;
    }
    return all;
  }

  async dashboard(uid: string): Promise<Dashboard> {
    const settings = await this.settings().catch(() => null);
    // Grafana 12 and later serve dashboards here in the classic schema, whichever schema they were saved in.
    if (settings?.namespace) {
      for (const version of ['v1', 'v1beta1']) {
        try {
          const path = `/apis/dashboard.grafana.app/${version}/namespaces/${encodeURIComponent(settings.namespace)}/dashboards/${encodeURIComponent(uid)}`;
          const result = await this.request<any>('GET', path);
          if (result?.spec && !result.status?.conversion?.failed) return this.prepare({ ...result.spec, uid });
        } catch (error) {
          if (error instanceof GrafanaError && (error.kind === 'network' || error.kind === 'timeout' || error.kind === 'auth')) throw error;
        }
      }
    }
    const legacy = await this.request<any>('GET', `/api/dashboards/uid/${encodeURIComponent(uid)}`);
    if (legacy?.dashboard?.elements) {
      throw new GrafanaError('server', 'Grafana could not convert this dashboard to a format the app can read.');
    }
    return this.prepare({ ...legacy.dashboard, uid });
  }

  private async prepare(dashboard: Dashboard): Promise<Dashboard> {
    // Dashboards from before Grafana 5 list their panels inside rows.
    const rows: any[] = (dashboard as any).rows ?? [];
    let panels: Panel[] = dashboard.panels ?? rows.flatMap((row, y) =>
      (row.panels ?? []).map((p: any, i: number) => ({ ...p, gridPos: { x: (i * (p.span ?? 12) * 2) % 24, y: y * 8, w: (p.span ?? 12) * 2, h: 8 } })));
    const resolve = async (panel: Panel): Promise<Panel> => {
      if (panel.panels?.length) return { ...panel, panels: await Promise.all(panel.panels.map(resolve)) };
      if (!panel.libraryPanel?.uid) return panel;
      const model = await this.libraryPanel(panel.libraryPanel.uid);
      return model ? { ...model, id: panel.id, gridPos: panel.gridPos, title: panel.title || model.title, libraryPanel: panel.libraryPanel } : panel;
    };
    panels = await Promise.all(panels.map(resolve));
    return { ...dashboard, title: dashboard.title ?? 'Untitled', panels };
  }

  private libraryPanel(uid: string): Promise<Panel | null> {
    let promise = this.libraryPanels.get(uid);
    if (!promise) {
      promise = this.request<any>('GET', `/api/library-elements/${encodeURIComponent(uid)}`).then((r) => r?.result?.model ?? null, () => null);
      this.libraryPanels.set(uid, promise);
    }
    return promise;
  }

  async alertRules(): Promise<AlertRule[]> {
    const response = await this.request<any>('GET', '/api/prometheus/grafana/api/v1/rules');
    return (response?.data?.groups ?? []).flatMap((group: any) =>
      (group.rules ?? []).filter((r: any) => r.type !== 'recording').map((rule: any): AlertRule => {
        const annotations = rule.annotations ?? {};
        const active = (rule.alerts ?? []).filter((a: any) => !/^(normal|inactive)/i.test(a.state ?? ''));
        return {
          uid: rule.uid ?? `${group.file}/${group.name}/${rule.name}`,
          name: rule.name, folder: group.file ?? '', group: group.name ?? '',
          state: rule.health === 'error' ? 'error' : rule.health === 'nodata' && rule.state === 'inactive' ? 'nodata' : rule.state,
          health: rule.health, labels: rule.labels ?? {}, annotations,
          activeAt: active.map((a: any) => a.activeAt).filter(Boolean).sort()[0],
          dashboardUid: annotations.__dashboardUid__,
          panelId: annotations.__panelId__ ? Number(annotations.__panelId__) : undefined,
        };
      }),
    );
  }

  /** Finds the data source a panel or query points at. Names and variables are both allowed. */
  async resolveDataSource(ref: DataSourceRef): Promise<DataSourceInfo | null> {
    const uid = typeof ref === 'string' ? ref : ref?.uid;
    const type = typeof ref === 'object' ? ref?.type : undefined;
    if (uid === 'grafana' || uid === '-- Grafana --') return { uid: 'grafana', name: '-- Grafana --', type: 'datasource' };
    if (uid === '__expr__' || type === '__expr__') return { uid: '__expr__', name: 'Expression', type: '__expr__' };
    const list = (await this.settings()).dataSources;
    if (!uid || uid === 'default') {
      return (type && list.find((d) => d.type === type && d.isDefault)) || list.find((d) => d.isDefault) || null;
    }
    return list.find((d) => d.uid === uid) ?? list.find((d) => d.name === uid) ?? (type ? { uid, type, name: uid } : null);
  }

  query(queries: unknown[], from: number, to: number): Promise<any> {
    return this.request('POST', '/api/ds/query', { queries, from: String(from), to: String(to) }, [400, 500, 502, 504]);
  }

  resource(uid: string, path: string): Promise<any> {
    return this.request('GET', `/api/datasources/uid/${encodeURIComponent(uid)}/resources/${path}`);
  }

  webUrl(path: string): string {
    return this.connection.url + path;
  }

  get isCloud(): boolean {
    return isCloudHost(this.connection.url);
  }
}

export type { DashboardVariable };
