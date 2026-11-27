// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from '@tailwindcss/vite'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // Front-end only dashboard: data lives in the browser until the API is ready.
  ssr: false,

  modules: ['@nuxtjs/i18n'],

  css: ['~/assets/css/main.css'],

  vite: { plugins: [tailwindcss()] },

  runtimeConfig: {
    public: {
      // Read from .env. Can be overridden at runtime with NUXT_PUBLIC_*.
      apiUrl: process.env.API_URL || '', // our own app API (not wired yet)
      branch: process.env.BRANCH || '',
      trueemitUrl: process.env.TRUEEMIT_URL || 'https://trueemit.dev', // pharmacy by-branch endpoints
      uploadUrl: process.env.UPLOAD_URL || 'https://api.trueemit.dev/cars/images',
      // Set by start.bat (NUXT_PUBLIC_LAN_URL) so Settings can show a link/QR for phones on the LAN.
      lanUrl: '',
    },
  },

  // trueemit.dev only sends CORS headers to *.trueemit.dev origins, so on localhost
  // the pharmacy endpoints are reached through the dev server instead.
  $development: {
    runtimeConfig: { public: { trueemitUrl: '/__trueemit' } },
    nitro: {
      devProxy: { '/__trueemit': { target: 'https://trueemit.dev', changeOrigin: true } },
    },
  },

  // Same proxy for the built server, used when the app runs locally (e.g. the kiosk script).
  // It only takes effect when NUXT_PUBLIC_TRUEEMIT_URL=/__trueemit is set at runtime.
  $production: {
    routeRules: { '/__trueemit/**': { proxy: 'https://trueemit.dev/**' } },
  },

  app: {
    head: {
      title: 'TrueEmit',
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@500&family=Inter:wght@400;500;600;700&family=Cairo:wght@400;500;600;700&display=swap',
        },
      ],
    },
  },

  i18n: {
    strategy: 'no_prefix',
    defaultLocale: 'ar',
    langDir: 'locales',
    locales: [
      { code: 'ar', language: 'ar-EG', dir: 'rtl', name: 'العربية', file: 'ar.json' },
      { code: 'en', language: 'en-US', dir: 'ltr', name: 'English', file: 'en.json' },
    ],
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'te_lang',
      redirectOn: 'root',
      fallbackLocale: 'ar',
    },
  },
})
