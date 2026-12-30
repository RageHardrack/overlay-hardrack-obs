<script setup lang="ts">
import { visualBox } from '~/utils/scene/regions';
import type { CaptureOptions, SceneConfig } from '~/utils/scene/types';

const FILLS: Readonly<Record<CaptureOptions['fill'], string>> = {
  'surface-80': 'bg-surface/80',
  'surface-50': 'bg-surface/50',
  none: '',
};

/**
 * The camera placeholder: OBS composites the real capture behind the overlay,
 * so the region only paints a framed, translucent box.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.camera);
const visual = computed(() =>
  visualBox(region.value.rect, region.value.aspect),
);
const capture = computed(() => [
  FILLS[region.value.fill],
  { 'frame-border': region.value.frame === 'border' },
]);
</script>

<template>
  <SceneRegion
    id="camera"
    :element="region.element"
    :rect="region.rect"
    :visual="visual"
  >
    <div class="capture" :class="capture" />
  </SceneRegion>
</template>
