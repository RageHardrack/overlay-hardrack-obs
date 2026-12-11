import { existsSync } from 'node:fs';
import { afterAll, describe, expect, test } from 'bun:test';

/**
 * O2.2 and O2.3 against the built server: the seven scene routes answer 200
 * with only their visible regions, the five legacy routes answer 302 to their
 * replacement, and an unknown pair answers 404.
 */
const OUTPUT_ENTRY = '.output/server/index.mjs';
const START_TIMEOUT_MS = 45_000;
const hasBuild = existsSync(OUTPUT_ENTRY);

interface RunningServer {
  readonly origin: string;
  stop(): Promise<void>;
}

const ALIASES: ReadonlyArray<readonly [string, string]> = [
  ['/', '/scenes/session/starting'],
  ['/main-show', '/scenes/just-chatting/default'],
  ['/countdown', '/scenes/session/countdown'],
  ['/be-right-back', '/scenes/session/be-right-back'],
  ['/goodbye', '/scenes/session/goodbye'],
];

const SCENES = [
  '/scenes/just-chatting/default',
  '/scenes/games/wow',
  '/scenes/games/lol',
  '/scenes/session/starting',
  '/scenes/session/countdown',
  '/scenes/session/be-right-back',
  '/scenes/session/goodbye',
] as const;

/** `data-region` values in DOM order. */
function regionsOf(html: string): string[] {
  return [...html.matchAll(/data-region="([^"]+)"/g)].map((match) => match[1]!);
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

async function startServer(): Promise<RunningServer> {
  const port = await reservePort();
  const origin = `http://127.0.0.1:${port}`;
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined) env[name] = value;
  }
  // Never let a developer machine reach a real deployment from a test run.
  for (const name of [
    'NUXT_TWITCH_CLIENT_ID',
    'NUXT_TWITCH_CLIENT_SECRET',
    'NUXT_TWITCH_OAUTH_URL',
    'NUXT_OVERLAY_API_KEY',
    'NUXT_GUILLIMAN_FEED_URL',
    'NUXT_GUILLIMAN_FEED_TOKEN',
  ]) {
    env[name] = '';
  }

  const child = Bun.spawn(['node', OUTPUT_ENTRY], {
    env: { ...env, PORT: String(port), HOST: '127.0.0.1' },
    stdout: 'ignore',
    stderr: 'ignore',
  });

  const deadline = Date.now() + START_TIMEOUT_MS;
  let lastError = 'server never answered';

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`server exited with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${origin}/scenes/session/starting`);
      if (response.status === 200) {
        return {
          origin,
          stop: async () => {
            child.kill();
            await child.exited;
          },
        };
      }
      lastError = `GET /scenes/session/starting answered ${response.status}`;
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

afterAll(async () => {
  for (const server of servers) await server.stop();
});

describe.skipIf(!hasBuild)('scene routes', () => {
  let origin = '';

  test(
    'starts the built server',
    async () => {
      const server = await startServer();
      servers.push(server);
      origin = server.origin;
      expect(origin).toStartWith('http://127.0.0.1:');
    },
    { timeout: START_TIMEOUT_MS },
  );

  test('every scene route answers 200', async () => {
    for (const path of SCENES) {
      const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
      expect({ path, status: response.status }).toEqual({ path, status: 200 });
    }
  });

  test('every legacy route answers 302 with the alias location (O2.3)', async () => {
    for (const [from, to] of ALIASES) {
      const response = await fetch(`${origin}${from}`, { redirect: 'manual' });

      expect({ from, status: response.status }).toEqual({
        from,
        status: 302,
      });
      expect({ from, location: response.headers.get('location') }).toEqual({
        from,
        location: to,
      });
    }
  });

  test('an unknown topic or layout answers 404', async () => {
    for (const path of [
      '/scenes/games/does-not-exist',
      '/scenes/does-not-exist/default',
      '/scenes/just-chatting/topic',
    ]) {
      const response = await fetch(`${origin}${path}`, { redirect: 'manual' });
      expect({ path, status: response.status }).toEqual({ path, status: 404 });
    }
  });

  test('just-chatting/default renders exactly its five regions (O2.2)', async () => {
    const html = await (
      await fetch(`${origin}/scenes/just-chatting/default`)
    ).text();

    expect(regionsOf(html).sort()).toEqual([
      'camera',
      'chat',
      'screen',
      'social',
      'sponsors',
    ]);
    expect(html.match(/data-stage/g)?.length).toBe(1);
    expect(html).toInclude('transform');
  });

  test('session/countdown renders the sponsors strip and the title (O2.2)', async () => {
    const html = await (
      await fetch(`${origin}/scenes/session/countdown`)
    ).text();

    expect(regionsOf(html).sort()).toEqual(['sponsors', 'title']);
    expect(html).not.toInclude('data-region="camera"');
    expect(html).not.toInclude('data-region="chat"');
  });

  test('the lifecycle copy and the countdown still render', async () => {
    const countdown = await (
      await fetch(`${origin}/scenes/session/countdown`)
    ).text();
    const goodbye = await (
      await fetch(`${origin}/scenes/session/goodbye`)
    ).text();

    expect(countdown).toInclude('El Stream empieza en:');
    expect(countdown).toInclude('00:00');
    expect(goodbye).toInclude('El Stream ha finalizado:');
    expect(goodbye).toInclude('¡Muchas gracias a todos!');
  });
});
