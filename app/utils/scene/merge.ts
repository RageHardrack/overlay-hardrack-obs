import type { SceneConfig, SceneLayer } from './types';

/**
 * The whole contract of the layer system, in six rules: layers apply left to
 * right, plain objects merge recursively, arrays are replaced, `undefined` is
 * absent, everything else replaces, and no input is mutated.
 */
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function mergeScene(
  config: SceneConfig,
  ...layers: readonly SceneLayer[]
): SceneConfig {
  return layers.reduce<SceneConfig>(
    (merged, layer) => mergeNode(merged, layer) as SceneConfig,
    config,
  );
}

function mergeNode(base: unknown, override: unknown): unknown {
  if (override === undefined) return base;
  if (Array.isArray(override)) return [...override];
  if (isPlainObject(base) && isPlainObject(override)) {
    const merged: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(override)) {
      merged[key] = mergeNode(base[key], value);
    }
    return merged;
  }
  return override;
}
