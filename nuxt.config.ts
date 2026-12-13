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
      // Set by start.bat (NUXT_PUBLIC_LAN_URL) so Settings can show a link/QR for phones on the LAN.
      lanUrl: "",
    },
  },

  // The business record, activation (the `secret` file) and uploaded logos are all local:
  // see server/utils/license.ts. Nothing is fetched from trueemit.dev.

  app: {
    head: {
      title: "TRUEEMIT",
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "theme-color", content: "#0f5a70" },
      ],
      link: [
        // TRUEEMIT icon (public/favicon.svg is the source; the PNG/ICO sizes are exported from it).
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "icon", type: "image/x-icon", href: "/favicon.ico", sizes: "48x48" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
        { rel: "manifest", href: "/site.webmanifest" },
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
