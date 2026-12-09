import {
  hideTokenQuery,
  readLastEventId,
  upstreamHeaders,
} from '~~/server/utils/feed';

/**
 * The same-origin SSE proxy: the only place the feed token exists. An
 * `EventSource` cannot send an `Authorization` header and an OBS browser source
 * cannot either, so the browser talks to this route and Guilliman only ever sees
 * the Nitro process (overlay layouts spec D7, guilliman D7).
 *
 * Fail closed: an unconfigured deployment answers 503 before any `fetch`, and
 * every scene keeps rendering.
 */
const UNAVAILABLE = 'The stream feed is unavailable.';

/**
 * A comment frame the proxy writes before the first upstream byte. Nitro does
 * not flush the response headers until the body produces something, so without
 * it an `EventSource` stays in `connecting` until Guilliman's first frame
 * (a heartbeat can be 15 s away). `:` lines are comments in SSE, so every client
 * ignores it.
 */
const PREAMBLE = ': open\n\n';

/** Prepends the preamble and keeps the upstream body otherwise untouched. */
function withPreamble(
  body: ReadableStream<Uint8Array>,
): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const encoder = new TextEncoder();
  let opened = false;

  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (!opened) {
        opened = true;
        controller.enqueue(encoder.encode(PREAMBLE));

        return;
      }

      return reader.read().then(({ done, value }) => {
        if (done) controller.close();
        else controller.enqueue(value);
      });
    },
    cancel(reason) {
      void reader.cancel(reason);
    },
  });
}

function unavailable() {
  return createError({
    statusCode: 503,
    statusMessage: 'Service Unavailable',
    message: UNAVAILABLE,
  });
}

export default defineEventHandler(async (event) => {
  // Read-write hygiene first: the URL may carry a token, and nothing below may
  // be able to log or echo it.
  hideTokenQuery(event);

  const { guillimanFeedUrl, guillimanFeedToken } = useRuntimeConfig();

  if (guillimanFeedUrl.length === 0 || guillimanFeedToken.length === 0) {
    console.warn(
      'feed.proxy.unconfigured: NUXT_GUILLIMAN_FEED_URL and NUXT_GUILLIMAN_FEED_TOKEN must both be set',
    );

    throw unavailable();
  }

  const lastEventId = readLastEventId(getQuery(event).lastEventId);
  const controller = new AbortController();

  // Registered BEFORE the fetch: a browser that leaves while Guilliman is still
  // thinking must release the upstream socket too, and registering this after
  // `await fetch` would leave a hung upstream attached to a client that no longer
  // exists.
  //
  // It listens on the RESPONSE, not the request: since Node 15 `IncomingMessage`
  // emits `close` as soon as the request message is complete, which for a GET is
  // before the stream has written a single byte and would abort the upstream
  // immediately. The response closes only when the client goes away (or the
  // stream ends on its own).
  event.node.res.on('close', () => {
    controller.abort();
  });

  let upstream: Response;

  try {
    upstream = await fetch(guillimanFeedUrl, {
      headers: upstreamHeaders(guillimanFeedToken, lastEventId),
      signal: controller.signal,
    });
  } catch {
    if (controller.signal.aborted) {
      // The browser left before Guilliman answered: nothing to send, and this is
      // not a feed failure, so it is not logged as one.
      return new Response(null, { status: 499 });
    }

    // A network error: the status is unknown and the body does not exist. One
    // log line, no URL and never the token.
    console.warn('feed.proxy.upstream_unreachable');

    throw unavailable();
  }

  if (!upstream.ok || upstream.body === null) {
    // The upstream body is never echoed and the status is only logged, so a
    // rejected token cannot leak into a browser response.
    console.warn(`feed.proxy.upstream_failed status=${upstream.status}`);
    await upstream.body?.cancel().catch(() => undefined);

    throw unavailable();
  }

  return new Response(withPreamble(upstream.body), {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store, no-transform',
      'x-accel-buffering': 'no',
      connection: 'keep-alive',
    },
  });
});
