// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-08',

  devtools: { enabled: false },

  modules: ['@nuxt/icon'],

  css: ['~/assets/css/tailwind.css'],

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
  // NUXT_TWITCH_CLIENT_ID, NUXT_TWITCH_CLIENT_SECRET, NUXT_TWITCH_OAUTH_URL and
  // NUXT_OVERLAY_API_KEY override the keys below. Env names come from
  // `snakeCase(key)`, so `OAuth` has to be spelled `Oauth`: `twitchOAuthUrl`
  // would map to NUXT_TWITCH_O_AUTH_URL and silently ignore the documented name.
  runtimeConfig: {
    twitchClientId: '',
    twitchClientSecret: '',
    twitchOauthUrl: '',
    overlayApiKey: '',
  },
});
