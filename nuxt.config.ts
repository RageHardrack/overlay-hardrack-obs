// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-08',

  devtools: { enabled: false },

  modules: ['@nuxt/icon'],

  css: ['~/assets/css/tailwind.css'],

  // The scene system owns the geometry (app/scenes/), so every legacy URL is a
  // 302 rather than a second page: cheap rollback to 0.1.0 (D9), and Chromium,
  // therefore the OBS Browser Source, follows it.
  routeRules: {
    '/': { redirect: { to: '/scenes/session/starting', statusCode: 302 } },
    '/main-show': {
      redirect: { to: '/scenes/just-chatting/default', statusCode: 302 },
    },
    '/countdown': {
      redirect: { to: '/scenes/session/countdown', statusCode: 302 },
    },
    '/be-right-back': {
      redirect: { to: '/scenes/session/be-right-back', statusCode: 302 },
    },
    '/goodbye': {
      redirect: { to: '/scenes/session/goodbye', statusCode: 302 },
    },
  },

  vite: {
    plugins: [tailwindcss()],
  },

  devServer: {
    port: Number(process.env.PORT) || 3001,
  },

  typescript: {
    nodeTsConfig: {
      compilerOptions: { types: ['node'] },
    },
  },

  // Empty defaults on purpose: these values are read at RUNTIME, so a build
  // without secrets (CI, GHCR image) still picks them up from NUXT_* env vars.
  // Nitro derives the env name from the key with `snakeCase`, so
  // `guillimanFeedUrl` is NUXT_GUILLIMAN_FEED_URL and `guillimanFeedToken` is
  // NUXT_GUILLIMAN_FEED_TOKEN. Both stay PRIVATE: the token never reaches the
  // browser, and nothing is added under `runtimeConfig.public`.
  runtimeConfig: {
    guillimanFeedUrl: '',
    guillimanFeedToken: '',
  },
});
