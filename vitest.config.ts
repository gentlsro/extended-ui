import { defineVitestConfig } from '@nuxt/test-utils/config'

export default defineVitestConfig({
  test: {
    environment: 'nuxt',
    environmentOptions: {
      nuxt: {
        overrides: { pages: true },
      },
    },
    setupFiles: ['temporal-polyfill/global'],
  },
})
