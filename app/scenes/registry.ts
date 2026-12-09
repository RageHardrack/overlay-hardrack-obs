import type { SceneConfig, SceneLayer } from '../utils/scene/types';
import { collect, resolveScene as resolve } from '../utils/scene/registry';

/**
 * The only Vite-specific module of the layer system: `import.meta.glob` makes
 * the file path the registration (D5), so adding a game is one new file and no
 * registry edit. The pure resolver it calls is unit-tested with explicit
 * imports, because the glob cannot run under `bun test` (R5).
 */
const topicLayers = import.meta.glob<{ default: SceneLayer }>('./*/topic.ts', {
  eager: true,
});
const layoutLayers = import.meta.glob<{ default: SceneLayer }>('./*/*.ts', {
  eager: true,
});

const sources = collect(topicLayers, layoutLayers);

/** `null` for an unknown pair, so the page answers 404 instead of an empty stage. */
export function resolveScene(
  topic: string,
  layout: string,
): SceneConfig | null {
  return resolve(topic, layout, sources);
}
