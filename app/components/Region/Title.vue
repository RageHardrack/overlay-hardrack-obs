<script setup lang="ts">
import { COPY } from '~/scenes/copy';
import type { SceneConfig } from '~/utils/scene/types';

/** The legacy countdown length of 0.1.0 (`useCountdown(60 * 5)`). */
const COUNTDOWN_SECONDS = 60 * 5;

/**
 * Scene copy: a heading, an optional second line and the countdown clock.
 * Lifecycle scenes only, so the region is hidden everywhere else.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.title);
const copy = computed(() => COPY[region.value.copy]);
const clock = region.value.timer ? useCountdown(COUNTDOWN_SECONDS) : null;
</script>

<template>
  <SceneRegion id="title" :element="region.element" :rect="region.rect">
    <div
      class="flex h-full w-full flex-col justify-center gap-4"
      :class="region.align === 'center' ? 'items-center' : 'items-start'"
    >
      <h2
        v-if="copy.heading"
        class="text-hero leading-none uppercase font-roboto-mono neonText"
      >
        {{ copy.heading }}
      </h2>

      <div
        v-if="clock"
        class="text-hero leading-none font-semibold font-roboto-mono neonText"
      >
        {{ clock.minutes }}:{{ clock.seconds }}
      </div>

      <p
        v-else-if="copy.subheading"
        class="text-hero leading-none font-semibold font-roboto-mono neonText"
      >
        {{ copy.subheading }}
      </p>
    </div>
  </SceneRegion>
</template>
