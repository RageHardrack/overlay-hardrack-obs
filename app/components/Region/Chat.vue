<script setup lang="ts">
import type { SceneConfig } from '~/utils/scene/types';

/**
 * The chat column: the frame plus `Chat/List` fed by the shared stream feed.
 * With zero lines it paints the same framed box as before the feed existed, so
 * an OBS composite is unchanged by a feed outage.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.chat);
const { lines, chatView } = useStreamFeed(props.config.regions);
</script>

<template>
  <SceneRegion id="chat" :element="region.element" :rect="region.rect">
    <div class="frame-border h-full w-full bg-surface/50">
      <ChatList :lines="lines" :options="chatView" />
    </div>
  </SceneRegion>
</template>
