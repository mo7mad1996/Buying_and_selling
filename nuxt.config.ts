// https://nuxt.com/docs/api/configuration/nuxt-config
import tailwindcss from "@tailwindcss/vite";

export default defineNuxtConfig({
  compatibilityDate: "2025-07-15",
  devtools: { enabled: true },

  // SPA dashboard; its API (server/) runs in the same Nuxt server and stores data in MongoDB.
  ssr: false,

  modules: ["@nuxtjs/i18n", "@nuxt/icon", "@ui-sdk/vue"],

  // Icons from https://icones.js.org (Iconify). Sets are installed locally, so nothing is fetched online.
  icon: {
    mode: "svg", // inline <svg>, so currentColor and [&_svg] styles keep working
    provider: "server",
    serverBundle: { collections: ["lucide", "openmoji", "iconoven"] },
    clientBundle: { scan: true, sizeLimitKb: 256 },
  },

  css: ["~/assets/css/main.css"],

  vite: { plugins: [tailwindcss()] },

  runtimeConfig: {
    // Server only. Read from .env; override at runtime with NUXT_MONGODB_URI, NUXT_SESSION_SECRET, ...
    // Full connection string; the database name is part of it (…/sales).
    mongodbUri: process.env.MONGODB_URI,
    sessionSecret: process.env.SESSION_SECRET || "",
    adminUsername: process.env.ADMIN_USERNAME,
    adminPassword: process.env.ADMIN_PASSWORD,
    public: {
      // Read from .env. Can be overridden at runtime with NUXT_PUBLIC_*.
      branch: process.env.BRANCH || "",
      trueemitUrl: process.env.TRUEEMIT_URL || "https://trueemit.dev", // pharmacy by-branch endpoints
      uploadUrl:
        process.env.UPLOAD_URL || "https://api.trueemit.dev/cars/images",
      // Set by start.bat (NUXT_PUBLIC_LAN_URL) so Settings can show a link/QR for phones on the LAN.
      lanUrl: "",
    },
  },

  // trueemit.dev only sends CORS headers to *.trueemit.dev origins, so on localhost
  // the pharmacy endpoints are reached through the dev server instead.
  $development: {
    runtimeConfig: { public: { trueemitUrl: "/__trueemit" } },
    nitro: {
      devProxy: {
        "/__trueemit": { target: "https://trueemit.dev", changeOrigin: true },
      },
    },
  },

  // Same proxy for the built server, used when the app runs locally (e.g. the kiosk script).
  // It only takes effect when NUXT_PUBLIC_TRUEEMIT_URL=/__trueemit is set at runtime.
  $production: {
    routeRules: { "/__trueemit/**": { proxy: "https://trueemit.dev/**" } },
  },

  app: {
    head: {
      title: "TRUEEMIT",
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
      ],
      link: [
        { rel: "preconnect", href: "https://fonts.googleapis.com" },
        {
          rel: "preconnect",
          href: "https://fonts.gstatic.com",
          crossorigin: "",
        },
        {
          rel: "stylesheet",
          href: "https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@500&family=Inter:wght@400;500;600;700&family=Cairo:wght@400;500;600;700&display=swap",
        },
      ],
    },
  },

  i18n: {
    strategy: "no_prefix",
    defaultLocale: "ar",
    langDir: "locales",
    locales: [
      {
        code: "ar",
        language: "ar-EG",
        dir: "rtl",
        name: "العربية",
        file: "ar.json",
      },
      {
        code: "en",
        language: "en-US",
        dir: "ltr",
        name: "English",
        file: "en.json",
      },
    ],
    // Arabic unless the user picked English (remembered by plugins/locale.client.ts), never the browser's language.
    detectBrowserLanguage: false,
  },
});
