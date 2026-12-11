import { describe, expect, test } from 'bun:test';

import base from '../app/scenes/base';
import { mergeScene } from '../app/utils/scene/merge';
import type { SceneLayer } from '../app/utils/scene/types';

/**
 * The merge table is the whole contract of the layer system: every row of the
 * spec's "Merge semantics" table is one test here.
 */
describe('mergeScene', () => {
  test('applies layers left to right, a later layer winning', () => {
    const merged = mergeScene(
      base,
      { regions: { chat: { maxLines: 10 } } },
      { regions: { chat: { maxLines: 40 } } },
    );

    expect(merged.regions.chat.maxLines).toBe(40);
  });

  test('merges plain objects key by key, never replacing a parent', () => {
    const merged = mergeScene(base, {
      regions: { chat: { maxLines: 12 } },
    });

    expect(merged.regions.chat.maxLines).toBe(12);
    // The rest of the chat region and every sibling region survive.
    expect(merged.regions.chat.rect).toEqual(base.regions.chat.rect);
    expect(merged.regions.chat.coalesceWindowMs).toBe(
      base.regions.chat.coalesceWindowMs,
    );
    expect(merged.regions.screen).toEqual(base.regions.screen);
    expect(merged.canvas).toEqual(base.canvas);
  });

  test('replaces arrays wholesale instead of concatenating them', () => {
    const items = [{ icon: 'github', label: 'only-one' }] as const;
    const merged = mergeScene(base, {
      regions: { social: { items } },
    });

    expect(merged.regions.social.items).toEqual(items);
    expect(merged.regions.social.items).not.toEqual(base.regions.social.items);

    const kinds = ['follow', 'unknown'] as const;
    const alertOverride = mergeScene(base, {
      regions: { alerts: { kinds } },
    });

    expect(alertOverride.regions.alerts.kinds).toEqual(kinds);
    expect(alertOverride.regions.alerts.kinds.length).toBe(2);
  });

  test('treats undefined as absent so the key inherits', () => {
    const layer = {
      regions: { chat: { maxLines: undefined } },
    } as unknown as SceneLayer;
    const merged = mergeScene(base, layer);

    expect(merged.regions.chat.maxLines).toBe(base.regions.chat.maxLines);
  });

  test('replaces primitives and declared nulls', () => {
    const merged = mergeScene(base, {
      background: 'transparent',
      regions: { screen: { aspect: null } },
    });

    expect(merged.background).toBe('transparent');
    expect(merged.regions.screen.aspect).toBeNull();
  });

  test('never mutates an input and returns new objects', () => {
    const snapshot = JSON.stringify(base);
    const layer: SceneLayer = { regions: { chat: { maxLines: 7 } } };
    const merged = mergeScene(base, layer);

    expect(JSON.stringify(base)).toBe(snapshot);
    expect(merged).not.toBe(base);
    expect(merged.regions).not.toBe(base.regions);
    expect(merged.regions.chat).not.toBe(base.regions.chat);
    expect(layer.regions?.chat?.maxLines).toBe(7);
  });

  test('with no layer the config comes back unchanged', () => {
    expect(mergeScene(base)).toEqual(base);
  });
});
