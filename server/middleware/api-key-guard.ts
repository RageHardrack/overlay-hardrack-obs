import type { H3Event } from 'h3';
import type { IncomingMessage } from 'node:http';
import {
  extractApiKey,
  isApiKeyValid,
  isProtectedApiPath,
  stripApiKeyQuery,
} from '~~/server/utils/apiKey';

const MISSING_CONFIGURATION =
  'The overlay API key is not configured (NUXT_OVERLAY_API_KEY), so the API is closed.';

const MISSING_KEY =
  'Send the overlay API key as the x-overlay-key header, as an Authorization: Bearer token or as the key query parameter.';

/** Node's request plus the `originalUrl` h3 and Nitro keep on it. */
interface RequestWithOriginalUrl extends IncomingMessage {
  originalUrl?: string;
}

/**
 * Removes every `key` query parameter from the request, so the secret cannot
 * reach an error report, a log line, an error body or a handler.
 *
 * `req.originalUrl` is the copy that matters: Nitro sets it once before the
 * middleware run, re-derives `event.path` and `req.url` per layer from captured
 * values, and `getRequestURL` (what error reports and the production error
 * handler use) prefers it over `event.path`.
 */
function hideApiKeyQuery(event: H3Event): void {
  const request = event.node.req as RequestWithOriginalUrl;

  if (typeof request.originalUrl === 'string') {
    request.originalUrl = stripApiKeyQuery(request.originalUrl);
  }

  if (typeof request.url === 'string') {
    request.url = stripApiKeyQuery(request.url);
  }

  // Belt and braces for the current layer's remaining reads (for example the
  // development error page, which prints `event.path`).
  if (typeof event._path === 'string') {
    event._path = stripApiKeyQuery(event._path);
  }
}

/**
 * Guards every `/api/*` route with the shared `overlayApiKey` secret. OBS pages
 * and static assets stay public. The key is never logged and never echoed back.
 */
export default defineEventHandler((event) => {
  if (!isProtectedApiPath(event.path)) return;

  // Read the key first: the URL it may have travelled in is sanitized straight
  // away, before any error response can echo it back.
  const provided = extractApiKey({
    headers: { get: (name: string) => getHeader(event, name) ?? null },
    query: getQuery(event),
  });

  hideApiKeyQuery(event);

  const { overlayApiKey } = useRuntimeConfig();

  // Fail closed: a deployment without a key must not expose the API at all.
  if (overlayApiKey.length === 0) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: MISSING_CONFIGURATION,
    });
  }

  if (!isApiKeyValid(provided, overlayApiKey)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: MISSING_KEY,
    });
  }
});
