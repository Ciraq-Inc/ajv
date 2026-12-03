// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  buildDir: process.env.NUXT_BUILD_DIR || '.nuxt',
  // glisse-vue (Liquid Glass UI) ships Vue/TS source. The Cloud Till no longer uses it (its SVG-filter lenses made the
  // phone layout crawl; the till's mobile controls are plain CSS now), so nothing imports it at the moment.
  build: { transpile: ['glisse-vue'] },
  vite: {
    // One copy of Vue: glisse-vue (packages/glisse-vue) is linked into node_modules and must not bring its own.
    resolve: { dedupe: ['vue'] },
    warmupEntry: false,
    plugins: [
      {
        name: 'fix-plugin-vue-export-helper-windows',
        enforce: 'pre',
        resolveId(id: string) {
          if (id === 'plugin-vue:export-helper' || id === '\0plugin-vue:export-helper') {
            return 'virtual:plugin-vue-export-helper'
          }
        },
        load(id: string) {
          if (id === 'virtual:plugin-vue-export-helper' || id === '\0plugin-vue:export-helper') {
            return `export default (sfc, props) => {
  const target = sfc.__vccOpts || sfc;
  for (const [key, val] of props) { target[key] = val; }
  return target;
}`
          }
        }
      }
    ],
    build: {
      // Split Firebase + vuefire into their own chunk so route-level chunks
      // are not bloated by Firebase code on pages that don't use it.
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (id.includes('/firebase/') || id.includes('@firebase/') || id.includes('/vuefire/')) {
                return 'firebase-vendor'
              }
              if (id.includes('/@heroicons/')) {
                return 'heroicons-vendor'
              }
            }
            return undefined
          }
        }
      }
    }
  },

  ssr: false,
  compatibilityDate: "2024-04-03",
  devtools: { enabled: false },
  app: {
    head: {
      charset: "utf-8",
      viewport: "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no",
      htmlAttrs: {
        lang: "en",
      },
      // Installable web app: iPhones only deliver web push to a site added to the Home Screen.
      link: [
        { rel: "manifest", href: "/manifest.webmanifest" },
        { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ],
      meta: [
        { name: "theme-color", content: "#520094" },
        { name: "mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-capable", content: "yes" },
        { name: "apple-mobile-web-app-title", content: "MedsGH" },
      ],
    },
    // Add page transitions for smoother navigation with pharmacy routing
    pageTransition: { name: 'page', mode: 'out-in' }
  },

  modules: [
    "@nuxtjs/tailwindcss",
    "shadcn-nuxt",
    "@nuxt/fonts",
    "@pinia/nuxt",
    "nuxt-vuefire",
    "nuxt-gtag",
    // Workaround: with ssr:false, Nuxt 3.15+ skips creating the SSR Vite server, so
    // vite:serverCreated(isServer:true) never fires and NUXT_VITE_NODE_OPTIONS.socketPath
    // is never set — causing "Vite Node IPC socket path not configured" on every request.
    // Fix: re-emit the hook on the client server. Also add input.server so that
    // resolveServerEntry() succeeds (it requires that key; entryPath is only metadata).
    function viteNodeSsrFix(_options: unknown, nuxt: any) {
      if (!nuxt.options.dev || nuxt.options.ssr) return
      nuxt.hook('vite:serverCreated', async (server: any, ctx: any) => {
        if (!ctx.isClient) return
        const input = server.config?.build?.rollupOptions?.input
        if (input && typeof input === 'object' && !Array.isArray(input) && !('server' in input)) {
          input.server = Object.values(input)[0]
        }
        await nuxt.callHook('vite:serverCreated', server, { isClient: false, isServer: true })
      })
    },
  ],

  shadcn: {
    prefix: 'Ui',
    componentDir: './components/ui',
  },

  fonts: {
    families: [
      {
        name: 'Poppins',
        provider: 'google',
        weights: ['100', '300', '400', '500', '600', '700', '900'],
        styles: ['normal', 'italic'],
      },
      {
        name: 'Roboto Slab',
        provider: 'google',
        weights: ['100 900'],
        styles: ['normal'],
      },
      {
        name: 'JetBrains Mono',
        provider: 'google',
        weights: ['400', '500'],
        styles: ['normal'],
      },
      {
        name: 'Space Grotesk',
        provider: 'google',
        weights: ['500', '700', '800'],
        styles: ['normal'],
      },
      {
        name: 'Plus Jakarta Sans',
        provider: 'google',
        weights: ['500', '600', '700', '800'],
        styles: ['normal'],
      },
      {
        name: 'Manrope',
        provider: 'google',
        weights: ['400', '500', '600', '700', '800'],
        styles: ['normal'],
      },
    ],
  },

  css: ["~/assets/css/tailwind.css"],

  // Plugins
  plugins: [
    '~/plugins/init-stores.js'
  ],

  gtag: {
		id: process.env.GTAG_ID ?? '',
	},

  vuefire: {
    // PRODUCTION SERVER
    config: {
      apiKey: process.env.FIREBASE_API_KEY,
      authDomain: process.env.FIREBASE_AUTH_DOMAIN,
      databaseURL: process.env.FIREBASE_AUTH_DATABASE_URL,
      projectId: process.env.FIREBASE_PROJECT_ID,
      storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,

      appId: process.env.FIREBASE_APP_ID,
      measurementId: process.env.FIREBASE_MEASUREMENT_ID,
    },
  },

  routeRules: {
    "/**": { prerender: false },
    "/dataconsumer": { redirect: { to: "https://data.medsgh.com/dataconsumer/dashboard", statusCode: 302 } },
    "/dataconsumer/dashboard": { redirect: { to: "https://data.medsgh.com/dataconsumer/dashboard", statusCode: 302 } },
    "/dataconsumer/sales-reports": { redirect: { to: "https://data.medsgh.com/dataconsumer/sales-reports", statusCode: 302 } },
    "/dataconsumer/purchase-reports": { redirect: { to: "https://data.medsgh.com/dataconsumer/purchase-reports", statusCode: 302 } },
    "/dataconsumer/profile": { redirect: { to: "https://data.medsgh.com/dataconsumer/profile", statusCode: 302 } },
  },

  // Runtime configuration for API endpoints
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE ?? process.env.API_BASE_URL ?? '',
      // Keep the customer refresh token in the API's HttpOnly cookie, not localStorage. Needs app and API on the same site.
      cookieRefresh: process.env.NUXT_PUBLIC_COOKIE_REFRESH === 'true',
      paystackPublicKey: process.env.NUXT_PUBLIC_PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_PUBLIC_KEY || 'pk_test_default',
      accessControlUsername: process.env.NUXT_PUBLIC_ACCESS_CONTROL_USERNAME || process.env.ACCESS_CONTROL_USERNAME || 'admin',
      accessControlPassword: process.env.NUXT_PUBLIC_ACCESS_CONTROL_PASSWORD || process.env.ACCESS_CONTROL_PASSWORD || ''
    }
  },

  // Dev server configuration
  devServer: {
    port: 4000,
   host: '0.0.0.0', 
  },
});
