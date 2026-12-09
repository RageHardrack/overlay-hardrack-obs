<script setup lang="ts">
import type { Component } from 'vue';

import RegionChat from '~/components/Region/Chat.vue';
import { visibleRegions } from '~/utils/scene/regions';
import RegionTitle from '~/components/Region/Title.vue';
import RegionAlerts from '~/components/Region/Alerts.vue';
import RegionCamera from '~/components/Region/Camera.vue';
import RegionScreen from '~/components/Region/Screen.vue';
import RegionSocial from '~/components/Region/Social.vue';
import RegionSponsors from '~/components/Region/Sponsors.vue';
import type { RegionId, SceneConfig } from '~/utils/scene/types';

/**
 * The single root of every scene (S4). It owns four things and nothing else:
 * the fixed 1920x1080 canvas, the scale that fits it in the Browser Source, the
 * background (or the transparent stage that lets OBS alpha show through) and
 * the paint order, which is fixed in code (D3) and never configured.
 */
const props = defineProps<{ config: SceneConfig }>();

const BODIES: Readonly<Record<RegionId, Component>> = {
  sponsors: RegionSponsors,
  title: RegionTitle,
  camera: RegionCamera,
  screen: RegionScreen,
  chat: RegionChat,
  alerts: RegionAlerts,
  social: RegionSocial,
};

const { scale } = useStageScale();
const regions = computed(() => visibleRegions(props.config));

const canvas = computed<Record<string, string>>(() => ({
  '--stage-scale': String(scale.value),
  '--canvas-w': `${props.config.canvas.width}px`,
  '--canvas-h': `${props.config.canvas.height}px`,
}));
</script>

<template>
  <div
    class="stage"
    data-stage
    :class="{ 'stage--canvas': props.config.background === 'canvas' }"
    :style="canvas"
  >
    <component
      :is="BODIES[id]"
      v-for="id in regions"
      :key="id"
      :config="props.config"
    />
  </div>
</template>

<style scoped>
.stage {
  position: relative;
  width: var(--canvas-w);
  height: var(--canvas-h);
  overflow: hidden;
  transform: scale(var(--stage-scale, 1));
  transform-origin: top left;
}

.stage--canvas {
  background: var(--color-canvas);
}
</style>
