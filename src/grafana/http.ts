import { Platform } from 'react-native';

export interface HttpRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
  timeoutMs: number;
}

export interface HttpResponse {
  status: number;
  body: string;
  contentType: string;
}

/** Provided by desktop/preload.cjs when the app runs in Electron. */
export interface DesktopBridge {
  request(request: HttpRequest): Promise<HttpResponse>;
  secrets: {
    get(key: string): Promise<string | null>;
    set(key: string, value: string): Promise<void>;
    remove(key: string): Promise<void>;
  };
  openExternal(url: string): Promise<void>;
}

export const desktop: DesktopBridge | undefined =
  Platform.OS === 'web' && typeof window !== 'undefined' ? (window as any).grafapp : undefined;

export async function send(request: HttpRequest): Promise<HttpResponse> {
  // The desktop shell makes requests outside the page, because Grafana doesn't send CORS headers.
  if (desktop) return desktop.request(request);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), request.timeoutMs);
  try {
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: controller.signal,
      credentials: 'omit',
    });
    return { status: response.status, body: await response.text(), contentType: response.headers.get('content-type') ?? '' };
  } catch (error) {
    throw controller.signal.aborted ? new Error('timeout') : error;
  } finally {
    clearTimeout(timer);
  }
}
