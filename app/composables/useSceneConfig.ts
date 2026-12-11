import type { ComputedRef } from 'vue';

import { resolveScene } from '~/scenes/registry';
import type { SceneConfig } from '~/utils/scene/types';

/**
 * Route params -> resolved, guarded `SceneConfig`. Unknown pairs throw a 404, so
 * a mistyped OBS URL is a visible 404 instead of an empty scene.
 */
export function useSceneConfig(): ComputedRef<SceneConfig> {
  const route = useRoute();

  return computed(() => {
    const topic = String(route.params.topic ?? '');
    const layout = String(route.params.layout ?? '');
    const config = resolveScene(topic, layout);

    if (!config) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Unknown scene',
        message: `No scene is registered for ${topic}/${layout}`,
      });
    }

    return config;
  });
}
