import { describe, expect, test } from 'bun:test';

import gamesWow from '../app/scenes/games/wow';
import gamesTopic from '../app/scenes/games/topic';
import { mergeScene } from '../app/utils/scene/merge';
import {
  SCENES,
  base,
  collect,
  layoutFiles,
  resolve,
  resolveScene,
  sources,
  topicFiles,
} from './support/scene-sources';

/**
 * O2.4 and O2.6: the path is the registration, the topic layer never becomes a
 * layout, and a resolved scene is exactly the merge of its three layers.
 */
describe('collect', () => {
  test('derives topic and layout from the file path', () => {
    const derived = sources
      .map((source) => `${source.topic}/${source.layout ?? 'topic'}`)
      .sort((a, b) => a.localeCompare(b));

    expect(derived).toEqual([
      'games/lol',
      'games/topic',
      'games/wow',
      'just-chatting/default',
      'just-chatting/topic',
      'session/be-right-back',
      'session/countdown',
      'session/goodbye',
      'session/starting',
      'session/topic',
    ]);
  });

  test('never offers topic.ts as a layout', () => {
    const layouts = sources.filter((source) => source.layout !== null);

    expect(layouts.map((source) => source.layout)).not.toContain('topic');
    expect(sources.filter((source) => source.layout === null).length).toBe(3);
  });

  test('stamps the path-derived id on a layer that has none', () => {
    for (const source of sources) {
      if (source.layout === null) continue;
      expect(source.layer.id).toBe(`${source.topic}/${source.layout}`);
    }
  });

  test('keeps a layer id that disagrees with the path, so the guard sees it', () => {
    const disagreeing = collect(topicFiles, {
      './games/typo.ts': { default: { id: 'games/wow' } },
    });
    const typo = disagreeing.find((source) => source.layout === 'typo');

    expect(typo?.layer.id).toBe('games/wow');
    expect(() => resolveScene('games', 'typo', disagreeing)).toThrow();
  });

  test('ignores files that are not one directory deep or are reserved', () => {
    const filtered = collect(
      { './base.ts': { default: {} }, './_shared/topic.ts': { default: {} } },
      {
        './games/_wip.ts': { default: {} },
        './games/deep/nested.ts': { default: {} },
      },
    );

    expect(filtered).toEqual([]);
  });
});

describe('resolveScene', () => {
  test('resolves just-chatting/default, games/wow and session/countdown', () => {
    for (const [topic, layout] of SCENES) {
      const config = resolveScene(topic, layout, sources);

      expect(config?.id).toBe(`${topic}/${layout}`);
    }
  });

  test('answers null for an unknown topic or an unknown layout', () => {
    expect(resolveScene('games', 'does-not-exist', sources)).toBeNull();
    expect(resolveScene('does-not-exist', 'default', sources)).toBeNull();
    expect(resolveScene('games', 'topic', sources)).toBeNull();
  });

  test('games/wow deep-equals base + games topic + wow layout (O2.4)', () => {
    const wowSource = sources.find(
      (source) => source.topic === 'games' && source.layout === 'wow',
    );

    expect(wowSource).toBeDefined();
    expect(resolve('games', 'wow')).toEqual(
      mergeScene(base, gamesTopic, wowSource!.layer),
    );
  });

  test('merging wow then lol keeps every key wow did not name (O2.4)', () => {
    const wow = resolve('games', 'wow');
    const lol = resolve('games', 'lol');
    const wowDeclared = gamesWow.regions ?? {};

    expect(wow.regions.chat.maxLines).toBe(40);
    expect(lol.regions.chat.maxLines).toBe(40);
    // wow moves the camera, lol moves it elsewhere; everything else is shared.
    expect(wow.regions.camera.rect).not.toEqual(lol.regions.camera.rect);
    expect(wow.regions.screen.rect).toEqual(lol.regions.screen.rect);
    expect(wow.regions.screen.aspect).toEqual(lol.regions.screen.aspect);
    expect(wow.regions.sponsors).toEqual(lol.regions.sponsors);

    for (const region of Object.keys(wow.regions) as Array<
      keyof typeof wow.regions
    >) {
      if (region in wowDeclared) continue;
      expect(wow.regions[region]).toEqual(lol.regions[region]);
    }
  });

  test('a new layout is one file and nothing else (O2.6)', () => {
    const withFixture = collect(topicFiles, {
      ...layoutFiles,
      './games/fixture.ts': { default: {} },
    });
    const fixture = resolveScene('games', 'fixture', withFixture);

    expect(fixture?.id).toBe('games/fixture');
    expect(fixture).toEqual(
      mergeScene(base, gamesTopic, { id: 'games/fixture' }),
    );
  });

  test('starts from the same base for every scene', () => {
    for (const [topic, layout] of SCENES) {
      const config = resolve(topic, layout);

      expect(config.canvas).toEqual(base.canvas);
      expect(config.safeInset).toBe(base.safeInset);
      expect(config.background).toBe(base.background);
    }
  });
});
