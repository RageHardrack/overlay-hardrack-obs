import { scaleFor } from '~/utils/scene/scale';

/**
 * Viewport -> canvas scale. SSR renders 1 (the design size); the browser
 * measures on mount and on resize, and the arithmetic itself lives in the pure
 * `scaleFor` so it tests without a DOM (O2.1).
 */
export function useStageScale() {
  const scale = ref(1);

  function update() {
    scale.value = scaleFor(window.innerWidth, window.innerHeight);
  }

  onMounted(() => {
    update();
    window.addEventListener('resize', update);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('resize', update);
  });

  return { scale };
}
