import { existsSync } from 'node:fs';
import { afterAll, describe, expect, test } from 'bun:test';

const OUTPUT_ENTRY = '.output/server/index.mjs';
const VALID_KEY = 'testkey';
const START_TIMEOUT_MS = 30_000;
const hasBuild = existsSync(OUTPUT_ENTRY);

interface RunningServer {
  readonly origin: string;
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

  // Never let the developer machine leak real credentials or keys into the
  // assertions below.
  env.NUXT_TWITCH_CLIENT_ID = '';
  env.NUXT_TWITCH_CLIENT_SECRET = '';
  env.NUXT_TWITCH_OAUTH_URL = '';
  env.NUXT_OVERLAY_API_KEY = '';

  return { ...env, ...overrides };
}

async function startServer(
  overrides: Record<string, string>,
): Promise<RunningServer> {
  const port = await reservePort();
  const origin = `http://127.0.0.1:${port}`;
  const child = Bun.spawn(['node', OUTPUT_ENTRY], {
    env: cleanEnv({ PORT: String(port), HOST: '127.0.0.1', ...overrides }),
    stdout: 'ignore',
    stderr: 'ignore',
  });

  const deadline = Date.now() + START_TIMEOUT_MS;
  let lastError = 'server never answered';

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `server exited with code ${child.exitCode} before answering on ${origin}`,
      );
    }

    try {
      const response = await fetch(`${origin}/`);
      if (response.status === 200) {
        return {
          origin,
          stop: async () => {
            child.kill();
            await child.exited;
          },
        };
      }
      lastError = `GET / answered ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await Bun.sleep(100);
  }

  child.kill();
  await child.exited;
  throw new Error(`server did not start on ${origin}: ${lastError}`);
}

const servers: RunningServer[] = [];

async function serve(overrides: Record<string, string>): Promise<string> {
  const server = await startServer(overrides);
  servers.push(server);
  return server.origin;
}

afterAll(async () => {
  for (const server of servers) await server.stop();
});

describe.skipIf(!hasBuild)('API key guard on the built server', () => {
  let origin = '';

  async function get(path: string, headers: Record<string, string> = {}) {
    return fetch(`${origin}${path}`, { headers, redirect: 'manual' });
  }

  test(
    'starts with a key configured',
    async () => {
      origin = await serve({ NUXT_OVERLAY_API_KEY: VALID_KEY });
      expect(origin).toStartWith('http://127.0.0.1:');
    },
    { timeout: START_TIMEOUT_MS },
  );

  test('keeps OBS pages public', async () => {
    // Legacy URLs became 302 aliases of the scene routes (O2, D9): neither the
    // alias nor the scene route asks for a key.
    for (const path of [
      '/',
      '/main-show',
      '/countdown',
      '/be-right-back',
      '/goodbye',
    ]) {
      const response = await get(path);
      expect({ path, status: response.status }).toEqual({ path, status: 302 });
    }

    for (const path of [
      '/scenes/just-chatting/default',
      '/scenes/session/countdown',
      '/scenes/games/wow',
    ]) {
      const response = await get(path);
      expect({ path, status: response.status }).toEqual({ path, status: 200 });
    }
  });

  test('rejects /api calls without a key', async () => {
    const response = await get('/api/chat-bot/stop');
    const body: unknown = await response.json();

    expect(response.status).toBe(401);
    expect(body).toMatchObject({ statusCode: 401 });
  });

  test('rejects /api calls with a wrong key', async () => {
    const under = await get('/api/chat-bot/stop', { 'x-overlay-key': 'nope' });
    const over = await get('/api/chat-bot/stop', {
      'x-overlay-key': `${VALID_KEY}-and-then-some`,
    });
    const bearer = await get('/api/chat-bot/stop', {
      authorization: 'Bearer nope',
    });

    expect([under.status, over.status, bearer.status]).toEqual([401, 401, 401]);
  });

  test('never echoes the provided key in the rejection', async () => {
    const provided = 'wrong-but-secret-value';
    const response = await get('/api/chat-bot/stop', {
      'x-overlay-key': provided,
    });
    const text = await response.text();

    expect(response.status).toBe(401);
    expect(text).not.toInclude(provided);
  });

  test('accepts the key in the x-overlay-key header', async () => {
    const response = await get('/api/chat-bot/stop', {
      'x-overlay-key': VALID_KEY,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      message: 'Bot desactivado correctamente',
    });
  });

  test('accepts the key as a Bearer token', async () => {
    const response = await get('/api/chat-bot/stop', {
      authorization: `Bearer ${VALID_KEY}`,
    });

    expect(response.status).toBe(200);
  });

  test('accepts the key as a query parameter', async () => {
    const response = await get(`/api/chat-bot/stop?key=${VALID_KEY}`);

    expect(response.status).toBe(200);
  });

  test('strips the key from the URL an error response reports', async () => {
    // get-token fails with no Twitch credentials, which is exactly the path
    // that used to echo `?key=` back in the error body.
    const failed = await get(
      `/api/auth/twitch/get-token?key=${VALID_KEY}&keep=1`,
    );
    const failedBody = await failed.text();

    expect(failed.status).toBe(500);
    expect(failedBody).not.toInclude(VALID_KEY);
    expect(failedBody).not.toInclude('key=');
    expect(failedBody).toInclude('keep=1');

    const rejected = await get('/api/chat-bot/stop?key=wrong-but-secret');
    const rejectedBody = await rejected.text();

    expect(rejected.status).toBe(401);
    expect(rejectedBody).not.toInclude('wrong-but-secret');
  });

  test('guards every /api route, not just the chat bot', async () => {
    for (const path of [
      '/api/chat-bot/init',
      '/api/chat-bot/stop',
      '/api/auth/twitch/get-token',
    ]) {
      const response = await get(path);
      expect({ path, status: response.status }).toEqual({ path, status: 401 });
    }
  });

  test(
    'fails closed when no key is configured',
    async () => {
      const unconfigured = await serve({ NUXT_OVERLAY_API_KEY: '' });

      const page = await fetch(`${unconfigured}/main-show`);
      const withAnyKey = await fetch(`${unconfigured}/api/chat-bot/stop`, {
        headers: { 'x-overlay-key': VALID_KEY },
      });
      const withoutKey = await fetch(`${unconfigured}/api/chat-bot/stop`);

      expect(page.status).toBe(200);
      expect(withAnyKey.status).toBe(503);
      expect(withoutKey.status).toBe(503);
      expect(await withAnyKey.json()).toMatchObject({ statusCode: 503 });
    },
    { timeout: START_TIMEOUT_MS },
  );
});
