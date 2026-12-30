import { describe, expect, test } from 'bun:test';

import { assertSceneConfig } from '../app/utils/scene/guard';
import { SCENES, base, resolve } from './support/scene-sources';

/**
 * O2.5: the runtime guard is the only path from `unknown` to `SceneConfig`, and
 * it must reject every shape the spec's Validation table names.
 */
const EXPECTED_ID = 'just-chatting/default';

/** A structural clone of the base config with one key replaced. */
function withPath(path: readonly string[], value: unknown): unknown {
  const draft = structuredClone(base) as unknown as Record<string, unknown>;
  // Every case isolates one key, so the id always matches the expected path.
  draft.id = EXPECTED_ID;
  let node = draft;
  for (const key of path.slice(0, -1)) {
    node = node[key] as Record<string, unknown>;
  }
  node[path[path.length - 1] as string] = value;
  return draft;
}

function messageOf(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('expected a rejection, the guard accepted the value');
}

function rejection(path: readonly string[], value: unknown): string {
  try {
    assertSceneConfig(withPath(path, value), EXPECTED_ID);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error(`the guard accepted ${path.join('.')} = ${String(value)}`);
}

describe('assertSceneConfig identity', () => {
  test('rejects an id that disagrees with the path', () => {
    expect(rejection(['id'], 'games/wow')).toInclude('id');
  });

  test('rejects a canvas that differs from 1920x1080', () => {
    expect(rejection(['canvas'], { width: 1280, height: 720 })).toInclude(
      'canvas',
    );
  });

  test('rejects a safe inset outside 0…160', () => {
    expect(rejection(['safeInset'], -1)).toInclude('safeInset');
    expect(rejection(['safeInset'], 161)).toInclude('safeInset');
  });

  test('rejects a background outside its union', () => {
    expect(rejection(['background'], 'gradient')).toInclude('background');
  });
});

describe('assertSceneConfig regions', () => {
  test('rejects an unknown region key', () => {
    const draft = withPath(['id'], EXPECTED_ID) as {
      regions: Record<string, unknown>;
    };
    draft.regions.ticker = { visible: false };

    expect(messageOf(() => assertSceneConfig(draft, EXPECTED_ID))).toInclude(
      'ticker',
    );
  });

  test('rejects a missing region', () => {
    const draft = withPath(['id'], EXPECTED_ID) as {
      regions: Record<string, unknown>;
    };
    delete draft.regions.chat;

    expect(messageOf(() => assertSceneConfig(draft, EXPECTED_ID))).toInclude(
      'chat',
    );
  });

  test('rejects an element outside the semantic union', () => {
    expect(rejection(['regions', 'chat', 'element'], 'div')).toInclude(
      'chat.element',
    );
  });

  test('rejects enum values outside their union', () => {
    expect(rejection(['regions', 'camera', 'fill'], 'black')).toInclude('fill');
    expect(rejection(['regions', 'camera', 'frame'], 'glow')).toInclude(
      'frame',
    );
    expect(rejection(['regions', 'title', 'copy'], 'hello')).toInclude('copy');
    expect(rejection(['regions', 'title', 'align'], 'end')).toInclude('align');
    expect(rejection(['regions', 'alerts', 'animation'], 'slide')).toInclude(
      'animation',
    );
    expect(rejection(['regions', 'sponsors', 'logotype'], 'other')).toInclude(
      'logotype',
    );
    expect(rejection(['regions', 'sponsors', 'sponsor'], 'acme')).toInclude(
      'sponsor',
    );
  });

  test('rejects a visible flag that is not a boolean', () => {
    expect(rejection(['regions', 'chat', 'visible'], 'yes')).toInclude(
      'visible',
    );
  });
});

describe('assertSceneConfig rects', () => {
  test('rejects a rect outside the safe area', () => {
    expect(
      rejection(['regions', 'chat', 'rect'], {
        x: 0,
        y: 205.33,
        w: 296,
        h: 669.33,
      }),
    ).toInclude('safe');
    expect(
      rejection(['regions', 'chat', 'rect'], {
        x: 1592,
        y: 205.33,
        w: 320,
        h: 669.33,
      }),
    ).toInclude('safe');
  });

  test('rejects a rect that exceeds the canvas', () => {
    expect(
      rejection(['regions', 'chat', 'rect'], {
        x: 100,
        y: 100,
        w: 2000,
        h: 200,
      }),
    ).toInclude('canvas');
  });

  test('rejects a width that is not a finite number', () => {
    expect(
      rejection(['regions', 'chat', 'rect'], {
        x: 1592,
        y: 205.33,
        w: Number.NaN,
        h: 669.33,
      }),
    ).toInclude('rect.w');
  });

  test('rejects a non-positive width or height', () => {
    expect(
      rejection(['regions', 'chat', 'rect'], { x: 100, y: 100, w: 0, h: 100 }),
    ).toInclude('rect.w');
    expect(
      rejection(['regions', 'chat', 'rect'], { x: 100, y: 100, w: 10, h: -1 }),
    ).toInclude('rect.h');
  });
});

describe('assertSceneConfig ranges', () => {
  test('rejects maxLines outside 1…100', () => {
    expect(rejection(['regions', 'chat', 'maxLines'], 0)).toInclude('maxLines');
    expect(rejection(['regions', 'chat', 'maxLines'], 101)).toInclude(
      'maxLines',
    );
  });

  test('rejects a coalesce window outside 0…600000', () => {
    expect(rejection(['regions', 'chat', 'coalesceWindowMs'], -1)).toInclude(
      'coalesceWindowMs',
    );
    expect(
      rejection(['regions', 'chat', 'coalesceWindowMs'], 600_001),
    ).toInclude('coalesceWindowMs');
  });

  test('rejects alert ranges', () => {
    expect(rejection(['regions', 'alerts', 'ttlMs'], 999)).toInclude('ttlMs');
    expect(rejection(['regions', 'alerts', 'ttlMs'], 60_001)).toInclude(
      'ttlMs',
    );
    expect(rejection(['regions', 'alerts', 'queueLimit'], 0)).toInclude(
      'queueLimit',
    );
    expect(rejection(['regions', 'alerts', 'queueLimit'], 51)).toInclude(
      'queueLimit',
    );
  });

  test('rejects a non-positive aspect that is not null', () => {
    expect(rejection(['regions', 'screen', 'aspect'], 0)).toInclude('aspect');
    expect(rejection(['regions', 'screen', 'aspect'], -1.5)).toInclude(
      'aspect',
    );
  });

  test('rejects an alert kind outside the closed feed union', () => {
    expect(
      rejection(['regions', 'alerts', 'kinds'], ['follow', 'cheer_up']),
    ).toInclude('kinds');
  });

  test('rejects a null where the type declares a value', () => {
    expect(rejection(['regions', 'chat'], null)).toInclude('regions.chat');
  });
});

describe('assertSceneConfig accepts the real configs', () => {
  test('every shipped scene passes its own guard', () => {
    for (const [topic, layout] of SCENES) {
      expect(resolve(topic, layout).id).toBe(`${topic}/${layout}`);
    }
    expect(assertSceneConfig(base, base.id).id).toBe(base.id);
  });

  test('freezes the accepted config', () => {
    const config = resolve('games', 'wow');

    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.regions.chat)).toBe(true);
    expect(Object.isFrozen(config.regions.social.items)).toBe(true);
  });

  test('rejects a value that is not an object', () => {
    for (const value of [null, undefined, 42, 'scene', [], true]) {
      expect(() => assertSceneConfig(value, EXPECTED_ID)).toThrow();
    }
  });
});
