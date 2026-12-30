<script setup lang="ts">
import type { Rect, RegionElement, RegionId } from '~/utils/scene/types';

/**
 * The absolute-rect shell every region renders. This is the one documented
 * exception to the workspace rule "no inline styles": the custom properties are
 * geometry data from the configuration, every declaration stays in CSS, and the
 * element is semantic (`header`, `section`, `aside`, `footer`), chosen by the
 * region.
 */
const props = defineProps<{
  id: RegionId;
  element: RegionElement;
  rect: Rect;
  /** The box a capture paints inside the rect; defaults to the rect itself. */
  visual?: Rect;
}>();

const geometry = computed<Record<string, string>>(() => {
  const visual = props.visual ?? props.rect;

  return {
    '--region-x': `${props.rect.x}px`,
    '--region-y': `${props.rect.y}px`,
    '--region-w': `${props.rect.w}px`,
    '--region-h': `${props.rect.h}px`,
    '--visual-x': `${visual.x - props.rect.x}px`,
    '--visual-y': `${visual.y - props.rect.y}px`,
    '--visual-w': `${visual.w}px`,
    '--visual-h': `${visual.h}px`,
  };
});
</script>

<template>
  <component
    :is="props.element"
    class="region"
    :data-region="props.id"
    :style="geometry"
  >
    <slot />
  </component>
</template>

<style scoped>
.region {
  position: absolute;
  left: var(--region-x);
  top: var(--region-y);
  width: var(--region-w);
  height: var(--region-h);
}
</style>
