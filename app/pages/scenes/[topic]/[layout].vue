<script setup lang="ts">
/**
 * The only scene route: `/scenes/<topic>/<layout>`. The resolver answers `null`
 * for an unknown pair and the composable turns that into a 404. The legacy
 * route names are 302 aliases in `nuxt.config.ts`.
 */
const config = useSceneConfig();
</script>

<template>
  <!-- Keyed on the scene id: a client-side switch between two scenes remounts
       the stage, so no region keeps the state (a countdown clock, a chat buffer)
       of the scene it replaced. -->
  <SceneStage :key="config.id" :config="config" />
</template>
