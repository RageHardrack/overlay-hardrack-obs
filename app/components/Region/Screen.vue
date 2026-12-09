<script setup lang="ts">
import { visualBox } from '~/utils/scene/regions';
import type { CaptureOptions, SceneConfig } from '~/utils/scene/types';

const FILLS: Readonly<Record<CaptureOptions['fill'], string>> = {
  'surface-80': 'bg-surface/80',
  'surface-50': 'bg-surface/50',
  none: '',
};

/**
 * The game or desktop capture placeholder. The configured rect is the layout
 * cell; a ratio keeps its aspect and centres the visual box inside it, so a
 * 21:9 screen lands where 0.1.0's `aspect-[21/9]` frame landed.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.screen);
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
    id="screen"
    :element="region.element"
    :rect="region.rect"
    :visual="visual"
  >
    <div class="capture" :class="capture" />
  </SceneRegion>
</template>
