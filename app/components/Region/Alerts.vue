<script setup lang="ts">
import type { SceneConfig, AlertsRegion } from '~/utils/scene/types';

/**
 * The alert rect plus the visible card. The kinds, the lifetime and the queue
 * length come from the layout; the queue itself is the pure reducer in
 * `app/utils/stream/alert-queue.ts`, driven by the shared feed.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.alerts);
const { alerts } = useStreamFeed(props.config.regions);

const current = computed(() => alerts.value.visible?.alert ?? null);
const animation = computed<AlertsRegion['animation']>(
  () => props.config.regions.alerts.animation,
);
const cardKey = computed(() =>
  current.value ? `${current.value.platform}:${current.value.eventId}` : 'none',
);
</script>

<template>
  <SceneRegion id="alerts" :element="region.element" :rect="region.rect">
    <div v-if="current" class="alerts">
      <AlertToast :key="cardKey" :alert="current" :animation="animation" />
    </div>
  </SceneRegion>
</template>

<style scoped>
.alerts {
  display: flex;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
}
</style>
