import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, test } from 'bun:test';
import { createServer, request as httpRequest } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';

import { parseFrame } from '../app/utils/stream/feed-client';
import {
  readLastEventId,
  stripTokenQuery,
  upstreamHeaders,
} from '../server/utils/feed';

/**
 * The proxy is the only place the feed token exists: it sends the token
 * upstream, forwards `Last-Event-ID`, never echoes either back, and fails closed
 * with a fixed body when the feed is not configured. The HTTP half replaces the
 * deleted API-key harness (spec, Test strategy).
 *
 * The streaming assertions use `node:http` as the client: Bun's `fetch` resolves
 * only when a response body completes, which an SSE stream never does.
 */
const OUTPUT_ENTRY = '.output/server/index.mjs';
const hasBuild = existsSync(OUTPUT_ENTRY);
const START_TIMEOUT_MS = 45_000;
const TIMEOUT_MS = 20_000;
const TOKEN = 'ovft_test_token_value';

const CHAT_FRAME =
  'id: epoch-1\nevent: chat\ndata: {"platform":"twitch","eventId":"abc-123","channelId":"12345","author":{"id":"1","login":"viewer","displayName":"Viewer","color":"#1E90FF","badges":[]},"text":"hola Kappa","emotes":[{"id":"25","name":"Kappa","start":5,"end":10}],"sentAt":"2026-12-09T23:10:01.412Z","replyTo":null,"highlight":false}\n\n';

const ALERT_FRAME =
  'id: epoch-2\nevent: alert\ndata: {"platform":"twitch","eventId":"evt-9","channelId":"12345","kind":"sub","actor":{"id":"2","displayName":"Lurker"},"amount":null,"tier":"1000","count":1,"message":null,"occurredAt":"2026-12-09T23:10:05.001Z"}\n\n';

describe('stripTokenQuery', () => {
  test('removes the token and keeps the other parameters', () => {
    expect(
      stripTokenQuery('/api/stream/feed?token=secret&lastEventId=e-1'),
    ).toBe('/api/stream/feed?lastEventId=e-1');
    expect(
      stripTokenQuery('/api/stream/feed?lastEventId=e-1&token=secret'),
    ).toBe('/api/stream/feed?lastEventId=e-1');
  });

  test('drops the query string when the token was the only parameter', () => {
    expect(stripTokenQuery('/api/stream/feed?token=secret')).toBe(
      '/api/stream/feed',
    );
  });

  test('removes every repeated token parameter', () => {
    expect(stripTokenQuery('/api/stream/feed?token=a&token=b')).toBe(
      '/api/stream/feed',
    );
  });

  test('leaves a request without a token untouched', () => {
    expect(stripTokenQuery('/api/stream/feed')).toBe('/api/stream/feed');
    expect(stripTokenQuery('/api/stream/feed?lastEventId=e-1')).toBe(
      '/api/stream/feed?lastEventId=e-1',
    );
    expect(stripTokenQuery('/api/stream/feed?')).toBe('/api/stream/feed?');
  });

  test('never leaves the token value in the result', () => {
    expect(
      stripTokenQuery('/api/stream/feed?token=ovft_top_secret'),
    ).not.toInclude('ovft_top_secret');
  });
});

describe('readLastEventId', () => {
  test('accepts an epoch and a sequence', () => {
    expect(readLastEventId('epoch-42')).toBe('epoch-42');
    expect(readLastEventId('3f2504e0-4f89-11d3-9a0c-0305e82c3301-7')).toBe(
      '3f2504e0-4f89-11d3-9a0c-0305e82c3301-7',
    );
  });

  test('drops a malformed, empty or non-string id', () => {
    for (const value of [
      undefined,
      null,
      '',
      'no-seq',
      '42',
      'e-',
      '-1',
      'e-1&x=2',
      42,
      {},
      ['e-1'],
    ]) {
      expect(readLastEventId(value)).toBeNull();
    }
  });

  test('drops an absurdly long id', () => {
    expect(readLastEventId(`${'a'.repeat(200)}-1`)).toBeNull();
  });
});

describe('upstreamHeaders', () => {
  test('sends the bearer token and asks for a stream', () => {
    expect(upstreamHeaders(TOKEN, null)).toEqual({
      accept: 'text/event-stream',
      authorization: `Bearer ${TOKEN}`,
    });
  });

  test('adds Last-Event-ID only when there is a valid id', () => {
    expect(upstreamHeaders(TOKEN, 'epoch-42')).toEqual({
      accept: 'text/event-stream',
      authorization: `Bearer ${TOKEN}`,
      'last-event-id': 'epoch-42',
    });
  });
});

interface FakeUpstream {
  readonly origin: string;
  readonly seen: Array<{ url: string; headers: Record<string, string> }>;
  readonly closed: () => number;
  emit(frame: string): void;
  failNext(status: number): void;
  stop(): void;
}

/**
 * A `node:http` fake of Guilliman's feed. It is deliberately not a `Bun.serve`
 * stream: Bun closes a `ReadableStream` response that has not produced a chunk
 * yet, so an idle fake cannot stand in for a feed with a long silence.
 */
async function startUpstream(): Promise<FakeUpstream> {
  const seen: FakeUpstream['seen'] = [];
  const clients = new Set<ServerResponse>();
  let closed = 0;
  let nextFailure: number | null = null;

  const server = createServer((request, response) => {
    seen.push({
      url: request.url ?? '',
      headers: Object.fromEntries(
        Object.entries(request.headers).map(([name, value]) => [
          name,
          String(value),
        ]),
      ),
    });

    if (nextFailure !== null) {
      const status = nextFailure;
      nextFailure = null;
      response.writeHead(status, { 'content-type': 'text/plain' });
      response.end('upstream secret body ovft_upstream_leak');
      return;
    }

    response.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    });
    response.flushHeaders();
    clients.add(response);

    const release = () => {
      if (!clients.delete(response)) return;
      closed += 1;
    };
    request.on('close', release);
    response.on('close', release);
  });

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address() as AddressInfo;

  return {
    origin: `http://127.0.0.1:${address.port}`,
    seen,
    closed: () => closed,
    emit(frame) {
      for (const client of clients) client.write(frame);
    },
    failNext(status) {
      nextFailure = status;
    },
    stop() {
      server.closeAllConnections();
      server.close();
    },
  };
}

interface StreamResponse {
  readonly status: number;
  readonly headers: Record<string, string>;
  text(): string;
  readUntil(needle: string, timeoutMs?: number): Promise<string>;
  abort(): void;
}

/** An SSE client built on `node:http`, so bytes are read as they arrive. */
function streamRequest(url: string): Promise<StreamResponse> {
  return new Promise((resolve, reject) => {
    const request = httpRequest(url, { method: 'GET' }, (response) => {
      const chunks: Buffer[] = [];
      let finished = false;

      response.on('data', (chunk: Buffer) => chunks.push(chunk));
      response.on('end', () => {
        finished = true;
      });
      response.on('error', () => {
        finished = true;
      });

      const text = () => Buffer.concat(chunks).toString('utf8');

      resolve({
        status: response.statusCode ?? 0,
        headers: Object.fromEntries(
          Object.entries(response.headers).map(([name, value]) => [
            name,
            Array.isArray(value) ? value.join(', ') : String(value),
          ]),
        ),
        text,
        async readUntil(needle: string, timeoutMs = 4_000) {
          const deadline = Date.now() + timeoutMs;

          while (Date.now() < deadline) {
            if (text().includes(needle) || finished) break;
            await Bun.sleep(20);
          }

          return text();
        },
        abort() {
          request.destroy();
          response.destroy();
        },
      });
    });

    request.on('error', reject);
    request.end();
  });
}

interface RunningServer {
  readonly origin: string;
  readonly stderr: () => string;
  stop(): Promise<void>;
}

async function reservePort(): Promise<number> {
  const probe = Bun.serve({
    port: 0,
    fetch: () => new Response(null, { status: 204 }),
  });
  const port = probe.port;
  await probe.stop(true);
  return port;
}

function cleanEnv(overrides: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined) env[name] = value;
  }

  // A developer machine must never reach a real feed or a real deployment.
  env.NUXT_GUILLIMAN_FEED_URL = '';
  env.NUXT_GUILLIMAN_FEED_TOKEN = '';

  return { ...env, ...overrides };
}

async function startServer(
  overrides: Record<string, string>,
): Promise<RunningServer> {
  const port = await reservePort();
  const origin = `http://127.0.0.1:${port}`;
  const dir = mkdtempSync(join(tmpdir(), 'overlay-feed-test-'));
  const stderrPath = join(dir, 'stderr.log');
  const child = Bun.spawn(['node', OUTPUT_ENTRY], {
    env: cleanEnv({ PORT: String(port), HOST: '127.0.0.1', ...overrides }),
    stdout: 'ignore',
    stderr: Bun.file(stderrPath),
  });

  const deadline = Date.now() + START_TIMEOUT_MS;
  let lastError = 'server never answered';

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`server exited with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${origin}/scenes/just-chatting/default`);
      if (response.status === 200) {
        return {
          origin,
          stderr: () => {
            try {
              return readFileSync(stderrPath, 'utf8');
            } catch {
              return '';
            }
          },
          stop: async () => {
            child.kill();
            await child.exited;
            rmSync(dir, { recursive: true, force: true });
          },
        };
      }
      lastError = `scene route answered ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await Bun.sleep(100);
  }

  child.kill();
  await child.exited;
  throw new Error(`server did not start on ${origin}: ${lastError}`);
}

/** Every text asset the browser can download from `.output/public`. */
function walk(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);

    return entry.isDirectory() ? walk(path) : [path];
  });
}

function publicBundle(): string {
  const root = join('.output', 'public');
  if (!existsSync(root)) return '';

  return walk(root)
    .filter((file) => /\.(js|mjs|css|html|json|txt)$/.test(file))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
}

const servers: RunningServer[] = [];
const upstreams: FakeUpstream[] = [];
const streams: StreamResponse[] = [];

async function serve(
  overrides: Record<string, string> = {},
): Promise<RunningServer> {
  const server = await startServer(overrides);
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

afterAll(async () => {
  for (const stream of streams) stream.abort();
  for (const server of servers) await server.stop();
  for (const upstream of upstreams) upstream.stop();
});

describe.skipIf(!hasBuild)('feed proxy', () => {
  test(
    'answers 503 and names no secret when the feed is not configured',
    { timeout: TIMEOUT_MS },
    async () => {
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: '',
        NUXT_GUILLIMAN_FEED_TOKEN: '',
      });

      const response = await fetch(`${server.origin}/api/stream/feed`);
      const body = await response.text();
      const scene = await fetch(
        `${server.origin}/scenes/just-chatting/default`,
      );

      expect(response.status).toBe(503);
      expect(body).toInclude('Service Unavailable');
      expect(body).not.toInclude('ovft');
      expect(scene.status).toBe(200);
      expect(server.stderr()).not.toInclude('ovft');
    },
  );

  test(
    'streams the upstream bytes with the streaming headers (O3.2)',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
        NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
      });

      const stream = await openStream(`${server.origin}/api/stream/feed`);
      upstream.emit(CHAT_FRAME);
      const text = await stream.readUntil('event: chat');

      expect(stream.status).toBe(200);
      expect(stream.headers['content-type']).toBe(
        'text/event-stream; charset=utf-8',
      );
      expect(stream.headers['cache-control']).toBe('no-store, no-transform');
      expect(stream.headers['x-accel-buffering']).toBe('no');
      expect(text).toInclude(CHAT_FRAME.trim());
      expect(parseFrame(text)?.event).toBe('chat');

      const [request] = upstream.seen;
      expect(request?.url).toBe('/api/v1/streaming/feed');
      expect(request?.headers.authorization).toBe(`Bearer ${TOKEN}`);
      expect(request?.headers.accept).toBe('text/event-stream');
      expect(request?.headers['last-event-id']).toBeUndefined();
    },
  );

  test(
    'forwards a chat and an alert frame unchanged (O3.2)',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
        NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
      });

      const stream = await openStream(`${server.origin}/api/stream/feed`);
      upstream.emit(CHAT_FRAME);
      upstream.emit(ALERT_FRAME);
      const text = await stream.readUntil('event: alert');

      expect(text).toInclude(CHAT_FRAME.trim());
      expect(text).toInclude(ALERT_FRAME.trim());
      expect(parseFrame(ALERT_FRAME.slice(0, -2))?.event).toBe('alert');
    },
  );

  test(
    'forwards a valid lastEventId and drops a malformed one (O3.4)',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
        NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
      });

      await openStream(`${server.origin}/api/stream/feed?lastEventId=epoch-42`);
      await openStream(
        `${server.origin}/api/stream/feed?lastEventId=not-an-id`,
      );

      const deadline = Date.now() + 4_000;
      while (upstream.seen.length < 2 && Date.now() < deadline)
        await Bun.sleep(20);

      expect(upstream.seen.length).toBe(2);
      expect(upstream.seen[0]?.headers['last-event-id']).toBe('epoch-42');
      expect(upstream.seen[1]?.headers['last-event-id']).toBeUndefined();
    },
  );

  test(
    'never forwards or echoes a token query parameter',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
        NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
      });

      const stream = await openStream(
        `${server.origin}/api/stream/feed?token=ovft_leaked_in_url`,
      );
      const text = await stream.readUntil('nothing-yet', 300);

      expect(text).not.toInclude('ovft_leaked_in_url');
      expect(upstream.seen[0]?.url).toBe('/api/v1/streaming/feed');
      expect(server.stderr()).not.toInclude('ovft_leaked_in_url');
    },
  );

  test(
    'maps an upstream 401 to a 503 that echoes nothing (O3.3)',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      upstream.failNext(401);
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
        NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
      });

      const response = await fetch(`${server.origin}/api/stream/feed`);
      const body = await response.text();

      expect(response.status).toBe(503);
      expect(body).not.toInclude(TOKEN);
      expect(body).not.toInclude('ovft_upstream_leak');
      expect(body).not.toInclude('upstream secret body');
      expect(server.stderr()).toInclude('401');
      expect(server.stderr()).not.toInclude(TOKEN);
    },
  );

  test(
    'aborts the upstream when the client disconnects',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
        NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
      });

      const stream = await openStream(`${server.origin}/api/stream/feed`);
      upstream.emit(CHAT_FRAME);
      await stream.readUntil('event: chat');

      stream.abort();

      const deadline = Date.now() + 5_000;
      while (upstream.closed() === 0 && Date.now() < deadline)
        await Bun.sleep(50);

      expect(upstream.closed()).toBeGreaterThan(0);
    },
  );

  test(
    'answers 404 on the retired Twitch and chat-bot routes (O3.7)',
    { timeout: TIMEOUT_MS },
    async () => {
      const server = await serve({});

      for (const path of [
        '/api/auth/twitch/get-token',
        '/api/chat-bot/init',
        '/api/chat-bot/stop',
      ]) {
        const response = await fetch(`${server.origin}${path}`);
        expect({ path, status: response.status }).toEqual({
          path,
          status: 404,
        });
      }
    },
  );

  test(
    'keeps the feed token and the upstream url out of the payload (O3.3)',
    { timeout: TIMEOUT_MS },
    async () => {
      const upstream = await serveUpstream();
      const server = await serve({
        NUXT_GUILLIMAN_FEED_URL: `${upstream.origin}/api/v1/streaming/feed`,
        NUXT_GUILLIMAN_FEED_TOKEN: TOKEN,
      });

      const html = await (
        await fetch(`${server.origin}/scenes/just-chatting/default`)
      ).text();

      expect(html).not.toInclude(TOKEN);
      expect(html).not.toInclude(upstream.origin);
      expect(publicBundle()).not.toInclude(TOKEN);
      expect(publicBundle()).not.toInclude(upstream.origin);
      expect(html).toInclude('data-region="chat"');
    },
  );
});
