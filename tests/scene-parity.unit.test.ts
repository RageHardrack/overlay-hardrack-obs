import { describe, expect, test } from 'bun:test';

import { scaleFor } from '../app/utils/scene/scale';
import type { Rect } from '../app/utils/scene/types';
import { SCENES, resolve } from './support/scene-sources';
import { visibleRegions, visualBox } from '../app/utils/scene/regions';

/**
 * O2.1 and O2.7. Table P is the geometry of 0.1.0 measured in the browser at a
 * 1920×1080 Browser Source (headless Chrome, `getBoundingClientRect`), not
 * derived from Tailwind: `2026-12-09` the overlay served 0.1.0 and the boxes
 * below are what the five legacy routes reported.
 */
const TOLERANCE = 0.5;

interface PinnedBox {
  readonly route: string;
  readonly region: string;
  readonly rect: Rect;
}

const TABLE_P: readonly PinnedBox[] = [
  {
    route: 'session/starting',
    region: 'sponsors',
    rect: { x: 32, y: 32, w: 1856, h: 149.33 },
  },
  {
    route: 'session/starting',
    region: 'camera',
    rect: { x: 32, y: 205.33, w: 1856, h: 842.66 },
  },
  {
    route: 'just-chatting/default',
    region: 'sponsors',
    rect: { x: 32, y: 32, w: 1544, h: 149.33 },
  },
  {
    route: 'just-chatting/default',
    region: 'camera',
    rect: { x: 1592, y: 32, w: 260, h: 149.33 },
  },
  {
    route: 'just-chatting/default',
    region: 'screen',
    rect: { x: 32, y: 205.33, w: 1544, h: 669.33 },
  },
  {
    route: 'just-chatting/default',
    region: 'chat',
    rect: { x: 1592, y: 205.33, w: 296, h: 669.33 },
  },
  {
    route: 'just-chatting/default',
    region: 'social',
    rect: { x: 1578.67, y: 898.66, w: 309.33, h: 149.33 },
  },
  {
    route: 'session/countdown',
    region: 'sponsors',
    rect: { x: 32, y: 32, w: 1856, h: 149.33 },
  },
  {
    route: 'session/countdown',
    region: 'title',
    rect: { x: 32, y: 205.33, w: 1856, h: 669.33 },
  },
  {
    route: 'session/be-right-back',
    region: 'sponsors',
    rect: { x: 32, y: 32, w: 1856, h: 149.33 },
  },
  {
    route: 'session/be-right-back',
    region: 'title',
    rect: { x: 32, y: 205.33, w: 1856, h: 669.33 },
  },
  {
    route: 'session/goodbye',
    region: 'sponsors',
    rect: { x: 32, y: 32, w: 1856, h: 149.33 },
  },
  {
    route: 'session/goodbye',
    region: 'title',
    rect: { x: 32, y: 205.33, w: 1856, h: 669.33 },
  },
];

function expectCloseBox(actual: Rect, expected: Rect, label: string) {
  for (const key of ['x', 'y', 'w', 'h'] as const) {
    const delta = Math.abs(actual[key] - expected[key]);
    if (delta > TOLERANCE) {
      throw new Error(
        `${label}.${key}: ${actual[key]} differs from the measured ${expected[key]} by ${delta}px`,
      );
    }
  }
  expect(true).toBe(true);
}

function route(topic: string, layout: string): string {
  return `${topic}/${layout}`;
}

describe('parity with 0.1.0 (O2.7)', () => {
  test('every pinned region of every route matches table P', () => {
    for (const pinned of TABLE_P) {
      const [topic, layout] = pinned.route.split('/') as [string, string];
      const config = resolve(topic, layout);
      const region =
        config.regions[pinned.region as keyof typeof config.regions];

      expect(region).toBeDefined();
      expect(region.visible).toBe(true);
      expectCloseBox(
        region.rect,
        pinned.rect,
        `${pinned.route}.${pinned.region}`,
      );
    }
  });

  test('every shipped route is pinned or documented as new', () => {
    const pinnedRoutes = new Set(TABLE_P.map((pinned) => pinned.route));
    const scenes = SCENES.map(([topic, layout]) => route(topic, layout));

    expect(scenes.filter((scene) => !pinnedRoutes.has(scene))).toEqual([
      'games/wow',
      'games/lol',
    ]);
  });
});

describe('capture aspect boxes (O2.7)', () => {
  test('the 21:9 screen paints 1544 × 661.71 at y 209.14', () => {
    const config = resolve('just-chatting', 'default');
    const box = visualBox(
      config.regions.screen.rect,
      config.regions.screen.aspect,
    );

    expectCloseBox(
      box,
      { x: 32, y: 209.14, w: 1544, h: 661.71 },
      'screen.visual',
    );
  });

  test('a null aspect fills the configured rect', () => {
    const config = resolve('just-chatting', 'default');
    const rect = config.regions.camera.rect;

    expect(visualBox(rect, null)).toEqual(rect);
  });

  test('a ratio taller than the rect is centred on the narrow axis', () => {
    const box = visualBox({ x: 100, y: 100, w: 400, h: 400 }, 1 / 2);

    expectCloseBox(box, { x: 200, y: 100, w: 200, h: 400 }, 'visual');
  });
});

describe('stage scale (O2.1)', () => {
  test('scaleFor maps the viewport onto the 1920×1080 canvas', () => {
    expect(scaleFor(1920, 1080)).toBe(1);
    expect(scaleFor(960, 540)).toBe(0.5);
    expect(scaleFor(1920, 540)).toBe(0.5);
    expect(scaleFor(2560, 1080)).toBe(1);
    expect(scaleFor(3840, 2160)).toBe(2);
  });
});

describe('visible regions (O2.2)', () => {
  test('just-chatting/default shows five regions in paint order', () => {
    expect(visibleRegions(resolve('just-chatting', 'default'))).toEqual([
      'screen',
      'camera',
      'chat',
      'social',
      'sponsors',
    ]);
  });

  test('session/countdown shows the sponsors strip and the title only', () => {
    expect(visibleRegions(resolve('session', 'countdown'))).toEqual([
      'sponsors',
      'title',
    ]);
  });

  test('session/starting shows the sponsors strip and the camera', () => {
    expect(visibleRegions(resolve('session', 'starting'))).toEqual([
      'camera',
      'sponsors',
    ]);
  });

  test('a hidden region still carries a validated rect', () => {
    const config = resolve('session', 'goodbye');

    expect(config.regions.chat.visible).toBe(false);
    expect(config.regions.chat.rect.w).toBeGreaterThan(0);
  });
});
