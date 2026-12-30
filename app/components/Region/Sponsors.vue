<script setup lang="ts">
import type { SceneConfig } from '~/utils/scene/types';

/**
 * The sponsor strip: the Hardrack mark and wordmark plus the Don Web Cloud
 * logo, inside the header region. Rendered from the configuration so a layout
 * can drop the sponsor without editing markup.
 */
const props = defineProps<{ config: SceneConfig }>();

const region = computed(() => props.config.regions.sponsors);
</script>

<template>
  <SceneRegion id="sponsors" :element="region.element" :rect="region.rect">
    <div class="flex h-full w-full items-center justify-between gap-x-10">
      <div
        v-if="region.logotype === 'hardrack'"
        class="flex items-center gap-x-6"
      >
        <LogoHardrack />
        <h1 class="text-hero leading-none uppercase font-metalick neonText">
          Hardrack
        </h1>
      </div>

      <div
        v-if="region.sponsor === 'donweb'"
        class="flex w-full items-center justify-center gap-x-6"
      >
        <LogoDonWebInvertido />
      </div>
    </div>
  </SceneRegion>
</template>
