import { hideTokenQuery, stripTokenQuery } from '~~/server/utils/feed';

/**
 * URL hygiene for every request, the successor of the removed API-key guard's
 * `stripApiKeyQuery`. An SSE client can only authenticate with a query
 * parameter, so `?token=` may arrive anywhere, and no response, error report or
 * log line may carry it.
 *
 * The feed proxy needs the request to continue with the token stripped; every
 * other URL has no use for it, and h3 builds its 404 message from the URL it
 * captured before any middleware ran (so rewriting the event's copies is not
 * enough). Those requests are sent to the clean URL instead, which keeps the
 * value out of every error body and every `Location` is the sanitized one.
 */
const FEED_PATH = '/api/stream/feed';

export default defineEventHandler((event) => {
  // Read before sanitizing: `hideTokenQuery` rewrites the copies `event.path`
  // falls back to, and the decision below needs the URL as it arrived.
  const arrived = event.path;
  hideTokenQuery(event);

  const stripped = stripTokenQuery(arrived);

  if (stripped === arrived) return;
  if (stripped.startsWith(FEED_PATH)) return;

  return sendRedirect(event, stripped, 302);
});
