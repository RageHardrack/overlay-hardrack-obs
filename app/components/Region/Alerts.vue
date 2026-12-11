<script setup lang="ts">
import type { SceneConfig } from '~/utils/scene/types';

/**
 * The alert card. The stack, the kinds and the lifetime come from the
 * configuration; O3 wires `Alert/Toast.vue` and the feed queue into this rect.
 * Until then the region is an empty box, which is also what a scene with no
 * alert shows.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.alerts);
</script>

<template>
  <SceneRegion id="alerts" :element="region.element" :rect="region.rect" />
</template>
