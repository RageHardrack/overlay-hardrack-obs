import { timingSafeEqual } from 'node:crypto';

/**
 * Header OBS or a browser can use to carry the shared overlay API key.
 * `Authorization: Bearer <key>` and `?key=<key>` are accepted as well.
 */
export const API_KEY_HEADER = 'x-overlay-key';

/** The parts of a request the guard needs, kept free of any Nitro/H3 type. */
export interface ApiKeyRequestParts {
  readonly headers: { get(name: string): string | null | undefined };
  readonly query: Readonly<Record<string, unknown>>;
}

const BEARER_TOKEN = /^bearer\s+(.+)$/i;

function firstString(value: unknown): string | null {
  if (typeof value === 'string') return value;

  if (Array.isArray(value)) {
    const [first] = value;
    return typeof first === 'string' ? first : null;
  }

  return null;
}

function normalize(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function bearerToken(authorization: string | null | undefined): string | null {
  const header = normalize(authorization);
  if (header === null) return null;

  const match = BEARER_TOKEN.exec(header);
  return match ? normalize(match[1]) : null;
}

/**
 * Reads the key from `x-overlay-key`, then `Authorization: Bearer`, then the
 * `key` query parameter. Returns `null` when the request carries no key, and
 * never logs or echoes the value.
 */
export function extractApiKey(parts: ApiKeyRequestParts): string | null {
  return (
    normalize(parts.headers.get(API_KEY_HEADER)) ??
    bearerToken(parts.headers.get('authorization')) ??
    normalize(firstString(parts.query.key))
  );
}

/**
 * Compares the provided key with the configured one in constant time.
 * An empty configured key always rejects: the guard fails closed.
 */
export function isApiKeyValid(
  provided: string | null,
  configured: string,
): boolean {
  if (provided === null || provided.length === 0) return false;
  if (configured.length === 0) return false;

  const encoder = new TextEncoder();
  const providedBytes = encoder.encode(provided);
  const configuredBytes = encoder.encode(configured);

  // `timingSafeEqual` throws on buffers of different length, so the length is
  // checked first; a length mismatch is only observable as a rejection.
  if (providedBytes.length !== configuredBytes.length) return false;

  return timingSafeEqual(providedBytes, configuredBytes);
}

/**
 * `/api` and everything below it is guarded; every other path stays public so
 * OBS browser sources keep loading. `/apix` or `/apiary` are not protected.
 */
export function isProtectedApiPath(path: string): boolean {
  const [pathname = ''] = path.split('?');
  return pathname === '/api' || pathname.startsWith('/api/');
}

/**
 * Removes every `key` query parameter from a request URL, keeping the rest of
 * the query string. A key that travelled in the URL must not reach a handler,
 * an error report or a log line.
 */
export function stripApiKeyQuery(url: string): string {
  const separatorIndex = url.indexOf('?');
  if (separatorIndex === -1) return url;

  const pathname = url.slice(0, separatorIndex);
  const params = new URLSearchParams(url.slice(separatorIndex + 1));
  if (!params.has('key')) return url;

  params.delete('key');
  const rest = params.toString();

  return rest.length > 0 ? `${pathname}?${rest}` : pathname;
}
