// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-08',

  devtools: { enabled: false },

  modules: ['@nuxt/icon', '@pinia/nuxt'],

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

  runtimeConfig: {
    twitchClientId: process.env.TWITCH_CLIENT_ID,
    twitchClientSecret: process.env.TWITCH_CLIENT_SECRET,
    twitchOAuthUrl: process.env.TWITCH_OAUTH_URL,
  },
});
