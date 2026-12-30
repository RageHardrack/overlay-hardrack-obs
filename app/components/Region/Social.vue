<script setup lang="ts">
import type { SceneConfig } from '~/utils/scene/types';

/**
 * The footer handles. The list is configuration, so a layout can hide one
 * account or add another without touching markup.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.social);
</script>

<template>
  <SceneRegion id="social" :element="region.element" :rect="region.rect">
    <div class="flex h-full w-full flex-col items-center justify-center">
      <div class="flex flex-col gap-y-1">
        <span
          v-for="item in region.items"
          :key="item.label"
          class="flex items-center justify-start gap-x-4"
        >
          <Icon :name="item.icon" size="32px" class="text-accent-strong" />
          <p class="text-content">{{ item.label }}</p>
        </span>
      </div>
    </div>
  </SceneRegion>
</template>
