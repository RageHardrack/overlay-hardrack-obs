<script setup lang="ts">
import type { SceneConfig } from '~/utils/scene/types';

/**
 * The chat column: the frame plus, from O3 on, `Chat/List.vue` fed by the
 * stream feed. The frame renders with zero lines, which keeps the OBS
 * composite behaviour of 0.1.0 unchanged.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.chat);
</script>

<template>
  <SceneRegion id="chat" :element="region.element" :rect="region.rect">
    <div class="frame-border h-full w-full bg-surface/50" />
  </SceneRegion>
</template>
