import type { H3Event } from 'h3';
import type { IncomingMessage } from 'node:http';

/**
 * Pure helpers of the feed proxy. They hold the two pieces that are easy to get
 * wrong — the resume id and the URL hygiene that keeps a token out of logs — and
 * they are tested directly, without a server.
 */

/** `<epoch>-<seq>`: the only shape the feed puts on an `id:` line. */
const LAST_EVENT_ID = /^[A-Za-z0-9-]+-\d+$/;
const MAX_LAST_EVENT_ID_LENGTH = 120;

/**
 * Validates the `?lastEventId=` the browser replays. Anything else is dropped,
 * so the upstream request carries no `Last-Event-ID` at all instead of a header
 * Guilliman would have to reject.
 */
export function readLastEventId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.length === 0 || value.length > MAX_LAST_EVENT_ID_LENGTH)
    return null;

  return LAST_EVENT_ID.exec(value) ? value : null;
}

/**
 * Removes every `token` query parameter from a request URL, keeping the rest of
 * the query string. The successor of the deleted `stripApiKeyQuery`: an
 * `EventSource` can only authenticate with a query parameter, so this proxy must
 * assume one may arrive and must never let it reach an error body or a log line.
 */
export function stripTokenQuery(url: string): string {
  const separatorIndex = url.indexOf('?');
  if (separatorIndex === -1) return url;

  const pathname = url.slice(0, separatorIndex);
  const params = new URLSearchParams(url.slice(separatorIndex + 1));
  if (!params.has('token')) return url;

  params.delete('token');
  const rest = params.toString();

  return rest.length > 0 ? `${pathname}?${rest}` : pathname;
}

/** The upstream request: the token lives here and nowhere else. */
export function upstreamHeaders(
  token: string,
  lastEventId: string | null,
): Record<string, string> {
  const headers: Record<string, string> = {
    accept: 'text/event-stream',
    authorization: `Bearer ${token}`,
  };

  if (lastEventId !== null) headers['last-event-id'] = lastEventId;

  return headers;
}

/** Node's request plus the `originalUrl` h3 and Nitro keep on it. */
interface RequestWithOriginalUrl extends IncomingMessage {
  originalUrl?: string;
}

/**
 * Rewrites every URL copy the framework holds, so a `token` that arrived in the
 * query string cannot reappear in an error page, an error report or a log line.
 * Error reports prefer `req.originalUrl`, which is set once before the handler
 * runs, over `event.path`.
 */
export function hideTokenQuery(event: H3Event): void {
  const request = event.node.req as RequestWithOriginalUrl;

  if (typeof request.originalUrl === 'string') {
    request.originalUrl = stripTokenQuery(request.originalUrl);
  }

  if (typeof request.url === 'string') {
    request.url = stripTokenQuery(request.url);
  }

  if (typeof event._path === 'string') {
    event._path = stripTokenQuery(event._path);
  }
}
