export default defineNuxtConfig({
  ssr: false,
  compatibilityDate: '2024-04-03',
  modules: ['@nuxtjs/tailwindcss', '@pinia/nuxt'],
  css: ['~/assets/css/theme.css'],
  build: {
    transpile: ['glisse-vue'],
  },
  app: {
    head: {
      title: 'MedsGH Data Portal',
      htmlAttrs: { lang: 'en', 'data-theme': 'light' },
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/rig-mark.svg' },
        { rel: 'apple-touch-icon', href: '/rig-mark.svg' },
      ],
    },
  },
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || 'https://api.medsgh.com',
    },
  },
  devServer: { port: 4001, host: '0.0.0.0' },
});
