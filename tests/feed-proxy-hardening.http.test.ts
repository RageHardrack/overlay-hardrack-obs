import { afterAll, describe, expect, test } from 'bun:test';

import type { OverlayServer } from './support/overlay-server';
import type { FakeUpstream, StreamResponse } from './support/feed-harness';
import {
  fireAndForget,
  startUpstream,
  streamRequest,
} from './support/feed-harness';
import {
  hasBuild,
  startOverlayServer,
  waitForOutput,
} from './support/overlay-server';

/**
 * The proxy's adversarial surface, ported from the independent verifier's
 * `proxy-probe.mjs` (O3 review): URL hygiene, `Last-Event-ID` injection, path
 * tricks, every upstream failure status, header echo, partial frames, redirects
 * and the 404 page. Only the checks the main suite did not already cover are
 * here.
 */
const TIMEOUT_MS = 30_000;
const TOKEN = 'ovft_test_token_value';

const servers: OverlayServer[] = [];
const upstreams: FakeUpstream[] = [];
const streams: StreamResponse[] = [];

async function serve(
  overrides: Record<string, string> = {},
): Promise<OverlayServer> {
  const server = await startOverlayServer(overrides);
  servers.push(server);
  return server;
}

async function serveUpstream(): Promise<FakeUpstream> {
  const upstream = await startUpstream();
  upstreams.push(upstream);
  return upstream;
}

async function openStream(url: string): Promise<StreamResponse> {
  const stream = await streamRequest(url);
  streams.push(stream);
  return stream;
}

function feedEnv(upstream: FakeUpstream): Record<string, string> {
  return {
    NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
    NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
  };
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 5_000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (predicate()) return true;
    await Bun.sleep(25);
  }

  return predicate();
}

afterAll(async () => {
  for (const stream of streams) stream.abort();
  for (const server of servers) await server.stop();
  for (const upstream of upstreams) upstream.stop();
});

describe.skipIf(!hasBuild)('feed proxy hardening', () => {
  test(
    'never forwards an arbitrary query, only the upstream url',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve(feedEnv(upstream));

      const stream = await openStream(
        `${server.origin}/api/stream/feed?token=ovft_urlleak&channel=x&foo=bar+baz`,
      );
      const text = await stream.readUntil('nothing-yet', 400);

      expect(upstream.seen[0]?.url).toBe('/api/v1/streaming/feed');
      expect(JSON.stringify(upstream.seen)).not.toInclude('ovft_urlleak');
      expect(JSON.stringify(upstream.seen)).not.toInclude('channel=x');
      expect(text).not.toInclude('ovft_urlleak');
      expect(server.stderr()).not.toInclude('ovft_urlleak');
    },
  );

  test(
    'drops a header-injection attempt and a repeated lastEventId',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve(feedEnv(upstream));

      await openStream(
        `${server.origin}/api/stream/feed?lastEventId=ep-1%0D%0AInjected:%20yes`,
      );
      await openStream(
        `${server.origin}/api/stream/feed?lastEventId=nope&lastEventId=ep-2`,
      );
      await waitFor(() => upstream.seen.length === 2);

      expect(upstream.seen[0]?.headers['last-event-id']).toBeUndefined();
      expect(upstream.seen[0]?.headers.injected).toBeUndefined();
      expect(upstream.seen[1]?.headers['last-event-id']).toBeUndefined();
    },
  );

  test(
    'does not forward a browser-sent Last-Event-ID header',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve(feedEnv(upstream));

      const stream = await streamRequest(`${server.origin}/api/stream/feed`);
      streams.push(stream);

      // The query parameter is the only resume channel the proxy reads; a header
      // from the browser must not reach Guilliman unvalidated.
      const withHeader = await fetch(`${server.origin}/api/stream/feed`, {
        headers: { 'last-event-id': 'ep-99' },
      });
      await withHeader.body?.cancel();

      await waitFor(() => upstream.seen.length >= 1);

      expect(
        upstream.seen.every(
          (request) => request.headers['last-event-id'] === undefined,
        ),
      ).toBe(true);
    },
  );

  test(
    'path tricks never reach a different upstream target',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve(feedEnv(upstream));

      for (const path of [
        '/api/stream/feed/',
        '/api/stream/feed/../auth/twitch',
        '/api/stream/feed%2f..%2f',
      ]) {
        const client = fireAndForget(`${server.origin}${path}`);
        await Bun.sleep(100);
        client.destroy();
      }

      await Bun.sleep(300);

      // A trick may still reach the proxy (a trailing slash is normalised), but it
      // can never change the upstream target or carry a query with it.
      expect(
        upstream.seen.every(
          (request) => request.url === '/api/v1/streaming/feed',
        ),
      ).toBe(true);
    },
  );

  test(
    'maps every upstream failure status to the same fixed 503',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve(feedEnv(upstream));

      for (const status of [401, 403, 429, 500]) {
        upstream.failNext(status);

        const response = await fetch(`${server.origin}/api/stream/feed`);
        const body = await response.text();

        expect({ status, http: response.status }).toEqual({
          status,
          http: 503,
        });
        expect({ status, body: body.includes('Service Unavailable') }).toEqual({
          status,
          body: true,
        });
        expect({
          status,
          echoed: body.includes('upstream secret body'),
        }).toEqual({
          status,
          echoed: false,
        });
        expect({ status, token: body.includes(TOKEN) }).toEqual({
          status,
          token: false,
        });
        // The upstream's own response headers are never copied to the browser.
        expect(response.headers.get('x-echo-auth')).toBeNull();
        // The log line names the upstream status, but it travels through the
        // child's stderr pipe and can land after the HTTP response, so wait for
        // it instead of racing the pipe.
        await waitForOutput(
          () => server.stderr(),
          (output) => output.includes(`status=${status}`),
        );
        expect({
          status,
          namesStatus: server.stderr().includes(`status=${status}`),
        }).toEqual({ status, namesStatus: true });
      }

      expect(server.stderr()).not.toInclude(TOKEN);
    },
  );

  test(
    'does not forward an upstream header that echoes the token',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve(feedEnv(upstream));

      upstream.echoAuthNext();
      const stream = await openStream(`${server.origin}/api/stream/feed`);
      await stream.readUntil('event: status');

      expect(Object.keys(stream.headers)).not.toInclude('x-echo-auth');
      expect(JSON.stringify(stream.headers)).not.toInclude(TOKEN);
    },
  );

  test(
    'ends the response when the upstream closes mid-frame',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve(feedEnv(upstream));

      upstream.partialNext();
      const stream = await openStream(`${server.origin}/api/stream/feed`);
      await stream.readUntil('partial', 2_000);
      await stream.done();

      expect(stream.text()).toInclude('{"partial":');
    },
  );

  test(
    'follows a redirect without sending the token to the new origin',
    { timeout: TIMEOUT_MS },
    async () => {
      const first = await serveUpstream();
      const sink = await serveUpstream();
      first.redirectNext(`${sink.origin}/sink?next=/x`);

      const server = await serve(feedEnv(first));
      const stream = await openStream(`${server.origin}/api/stream/feed`);
      await stream.readUntil('nothing-yet', 1_000);

      expect(sink.seen.length).toBe(1);
      expect(sink.seen[0]?.url).toBe('/sink?next=/x');
      expect(sink.seen[0]?.headers.authorization).toBeUndefined();
      expect(JSON.stringify(sink.seen)).not.toInclude(TOKEN);
    },
  );

  test(
    'never echoes a token query, not even on a 404 page',
    { timeout: TIMEOUT_MS },
    async () => {
      const server = await serve();

      // h3 builds its 404 message from the URL it captured before any middleware
      // ran, so a token-bearing URL is answered with a redirect to the clean one.
      const redirected = await fetch(
        `${server.origin}/api/nothing?token=ovft_pageleak`,
        { redirect: 'manual' },
      );
      const redirectBody = await redirected.text();

      expect(redirected.status).toBe(302);
      expect(redirected.headers.get('location')).toBe('/api/nothing');
      expect(redirectBody).not.toInclude('ovft_pageleak');

      const notFound = await fetch(`${server.origin}/api/nothing`);
      const notFoundBody = await notFound.text();

      expect(notFound.status).toBe(404);
      expect(notFoundBody).not.toInclude('ovft_pageleak');
    },
  );
});
