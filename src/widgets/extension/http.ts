import type { HttpRequest, HttpResponse } from '@/grafana/http';

/** Provided by WidgetsRefresh.swift. */
declare const __send: (request: string, done: (error: string | null, status: number, contentType: string, body: string) => void) => void;

/** Takes the place of `@/grafana/http` in the widget extension, which has no `fetch`. */
export const send = (request: HttpRequest) => new Promise<HttpResponse>((resolve, reject) => {
  __send(JSON.stringify(request), (error, status, contentType, body) => (error ? reject(new Error(error)) : resolve({ status, contentType, body })));
});
