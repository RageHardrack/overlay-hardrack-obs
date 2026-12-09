import {
  extractApiKey,
  isApiKeyValid,
  isProtectedApiPath,
} from '~~/server/utils/apiKey';

const MISSING_CONFIGURATION =
  'The overlay API key is not configured (NUXT_OVERLAY_API_KEY), so the API is closed.';

const MISSING_KEY =
  'Send the overlay API key as the x-overlay-key header, as an Authorization: Bearer token or as the key query parameter.';

/**
 * Guards every `/api/*` route with the shared `overlayApiKey` secret. OBS pages
 * and static assets stay public. The key is never logged and never echoed back.
 */
export default defineEventHandler((event) => {
  if (!isProtectedApiPath(event.path)) return;

  const { overlayApiKey } = useRuntimeConfig();

  // Fail closed: a deployment without a key must not expose the API at all.
  if (overlayApiKey.length === 0) {
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable',
      message: MISSING_CONFIGURATION,
    });
  }

  const provided = extractApiKey({
    headers: { get: (name: string) => getHeader(event, name) ?? null },
    query: getQuery(event),
  });

  if (!isApiKeyValid(provided, overlayApiKey)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: MISSING_KEY,
    });
  }
});
