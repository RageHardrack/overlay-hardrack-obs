import { afterAll, describe, expect, test } from 'bun:test';

import type { OverlayServer } from './support/overlay-server';
import { hasBuild, startOverlayServer } from './support/overlay-server';

/**
 * O2.2 and O2.3 against the built server: the seven scene routes answer 200
 * with only their visible regions, the five legacy routes answer 302 to their
 * replacement, and an unknown pair answers 404.
 */
const TIMEOUT_MS = 30_000;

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

const servers: OverlayServer[] = [];

async function serve(): Promise<OverlayServer> {
  const server = await startOverlayServer();
  servers.push(server);
  return server;
}

afterAll(async () => {
  for (const server of servers) await server.stop();
});

describe.skipIf(!hasBuild)('scene routes', () => {
  let origin = '';

  test(
    'starts the built server on the port it reports',
    { timeout: TIMEOUT_MS },
    async () => {
      const server = await serve();
      origin = server.origin;
      expect(origin).toStartWith('http://127.0.0.1:');
      expect(server.stdout()).toInclude('Listening on http://127.0.0.1:');
    },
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
