import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';

const OUTPUT_ENTRY = '.output/server/index.mjs';
const VALID_KEY = 'testkey';
const hasBuild = existsSync(OUTPUT_ENTRY);
const START_TIMEOUT_MS = 30_000;

interface RunningServer {
  readonly origin: string;
  readonly stderrPath: string;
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
  const dir = mkdtempSync(join(tmpdir(), 'overlay-guard-test-'));
  const stderrPath = join(dir, 'stderr.log');
  const child = Bun.spawn(['node', OUTPUT_ENTRY], {
    env: cleanEnv({ PORT: String(port), HOST: '127.0.0.1', ...overrides }),
    stdout: 'ignore',
    stderr: Bun.file(stderrPath),
  });
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error(`server exited with code ${child.exitCode}`);
    try {
      const response = await fetch(`${origin}/`);
      if (response.status === 200) {
        return {
          origin,
          stderrPath,
          stop: async () => {
            child.kill();
            await child.exited;
            rmSync(dir, { recursive: true, force: true });
          },
        };
      }
    } catch {
      /* retry */
    }
    await Bun.sleep(100);
  }
  child.kill();
  await child.exited;
  throw new Error(`server did not start on ${origin}`);
}

const servers: RunningServer[] = [];
afterAll(async () => {
  for (const server of servers) await server.stop();
});

describe.skipIf(!hasBuild)('API key guard adversarial probes', () => {
  let origin = '';
  test(
    'starts with a key configured',
    async () => {
      const server = await startServer({ NUXT_OVERLAY_API_KEY: VALID_KEY });
      servers.push(server);
      origin = server.origin;
    },
    START_TIMEOUT_MS,
  );
  test('no path trick reaches an /api handler without the key (S10)', async () => {
    for (const path of [
      '/api',
      '/api/',
      '/API/chat-bot/stop',
      '/api/chat-bot/stop/',
      '//api/chat-bot/stop',
      '/%61pi/chat-bot/stop',
      '/api%2Fchat-bot%2Fstop',
      '/api%2fchat-bot%2fstop',
      '/./api/chat-bot/stop',
      '/foo/../api/chat-bot/stop',
      '/api//chat-bot/stop',
      '/api/./chat-bot/stop',
      '/api/chat-bot/../chat-bot/stop',
      '/apix/chat-bot/stop',
      '/api../chat-bot/stop',
      '/api/chat-bot/stop?key=',
    ]) {
      const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
      expect([200, 500], `${path} answered ${response.status}`).not.toContain(
        response.status,
      );
    }
  });
  test('guards non-GET methods without the key (S10)', async () => {
    const response = await fetch(`${origin}/api/chat-bot/stop`, {
      method: 'POST',
    });
    expect(response.status).toBe(401);
  });
  test('only the first ?key= value counts (S10)', async () => {
    const wrongFirst = await fetch(
      `${origin}/api/chat-bot/stop?key=x&key=${VALID_KEY}`,
    );
    const rightFirst = await fetch(
      `${origin}/api/chat-bot/stop?key=${VALID_KEY}&key=x`,
    );
    expect(wrongFirst.status).toBe(401);
    expect(rightFirst.status).toBe(200);
  });
  test(
    'NUXT_TWITCH_OAUTH_URL (README-documented name) configures the token URL (blocker 1)',
    async () => {
      const server = await startServer({
        NUXT_OVERLAY_API_KEY: VALID_KEY,
        NUXT_TWITCH_OAUTH_URL: 'http://127.0.0.1:1/',
      });
      servers.push(server);
      const response = await fetch(
        `${server.origin}/api/auth/twitch/get-token`,
        { headers: { 'x-overlay-key': VALID_KEY } },
      );
      expect(response.status).toBe(500);
      const stderr = readFileSync(server.stderrPath, 'utf8');
      expect(stderr).toInclude('http://127.0.0.1:1/');
    },
    START_TIMEOUT_MS,
  );
  test(
    'the ?key= value never reaches the server error log (blocker 2)',
    async () => {
      const server = await startServer({ NUXT_OVERLAY_API_KEY: VALID_KEY });
      servers.push(server);
      const response = await fetch(
        `${server.origin}/api/auth/twitch/get-token?key=${VALID_KEY}`,
      );
      expect(response.status).toBe(500);
      const stderr = readFileSync(server.stderrPath, 'utf8');
      expect(stderr).not.toInclude(VALID_KEY);
    },
    START_TIMEOUT_MS,
  );
});
