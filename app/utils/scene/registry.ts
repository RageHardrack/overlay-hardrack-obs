import base from '../../scenes/base';
import { mergeScene } from './merge';
import { assertSceneConfig } from './guard';
import type { SceneConfig, SceneLayer } from './types';

/**
 * Layer discovery, kept pure so `bun test` exercises the real resolver with
 * explicit imports and never depends on Vite's `import.meta.glob` (R5).
 */

export interface LayerSource {
  readonly topic: string;
  /** `null` for the topic layer itself. */
  readonly layout: string | null;
  readonly layer: SceneLayer;
}

/** `./<topic>/<file>.ts` — the shape of an `import.meta.glob` key. */
const LAYER_PATH = /^\.\/([^/]+)\/([^/]+)\.ts$/;
const TOPIC_FILE = 'topic';

function parse(path: string): { topic: string; name: string } | null {
  const match = LAYER_PATH.exec(path);
  if (!match) return null;

  const topic = match[1];
  const name = match[2];
  if (!topic || !name || topic.startsWith('_')) return null;

  return { topic, name };
}

/** A layer that declares no id inherits the one its path names (D5). */
function stamp(topic: string, name: string, layer: SceneLayer): SceneLayer {
  return { ...layer, id: layer.id ?? `${topic}/${name}` };
}

export function collect(
  topicFiles: Record<string, { default: SceneLayer }>,
  layoutFiles: Record<string, { default: SceneLayer }>,
): readonly LayerSource[] {
  const sources: LayerSource[] = [];

  for (const [path, module] of Object.entries(topicFiles)) {
    const parsed = parse(path);
    if (!parsed || parsed.name !== TOPIC_FILE) continue;

    sources.push({ topic: parsed.topic, layout: null, layer: module.default });
  }

  for (const [path, module] of Object.entries(layoutFiles)) {
    const parsed = parse(path);
    if (!parsed || parsed.name === TOPIC_FILE || parsed.name.startsWith('_')) {
      continue;
    }

    sources.push({
      topic: parsed.topic,
      layout: parsed.name,
      layer: stamp(parsed.topic, parsed.name, module.default),
    });
  }

  return sources;
}

/**
 * `base` → topic → layout. `null` means "no such scene", so a mistyped OBS URL
 * answers 404 instead of rendering an empty stage.
 */
export function resolveScene(
  topic: string,
  layout: string,
  sources: readonly LayerSource[],
): SceneConfig | null {
  const topicSource = sources.find(
    (source) => source.topic === topic && source.layout === null,
  );
  const layoutSource = sources.find(
    (source) => source.topic === topic && source.layout === layout,
  );

  if (!topicSource || !layoutSource) return null;

  return assertSceneConfig(
    mergeScene(base, topicSource.layer, layoutSource.layer),
    `${topic}/${layout}`,
  );
}
