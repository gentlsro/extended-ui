// @unocss-include
import { resolve } from 'pathe'

const monacoEsmPath = resolve(import.meta.dirname, 'node_modules/monaco-editor/esm/vs')

export default defineNuxtConfig({
  extends: ['@gentl/ui'],

  $meta: {
    name: 'extended-ui',
  },

  components: {
    dirs: [
      { path: './components', pathPrefix: false },
    ],
  },

  future: {
    compatibilityVersion: 5,
  },

  vite: {
    resolve: {
      alias: {
        'monaco-editor/esm/vs': monacoEsmPath,
      },
    },
    optimizeDeps: {
      exclude: ['monaco-editor', 'monaco-yaml'],
      include: [
        '@floating-ui/dom',
        '@floating-ui/vue',
        '@tiptap/core',
        '@tiptap/extension-code',
        '@tiptap/extension-details',
        '@tiptap/extension-file-handler',
        '@tiptap/extension-heading',
        '@tiptap/extension-horizontal-rule',
        '@tiptap/extension-image',
        '@tiptap/extension-link',
        '@tiptap/extension-list',
        '@tiptap/extension-placeholder',
        '@tiptap/extension-text-align',
        '@tiptap/extension-text-style',
        '@tiptap/markdown',
        '@tiptap/pm/state',
        '@tiptap/starter-kit',
        '@tiptap/vue-3',
        '@gentl/extended-ui > @typescript/ata',
        'sortablejs',
      ],
    },
  },

  i18n: {
    autoDeclare: false,
    langDir: '../i18n',
    defaultLocale: 'en-US',
    compilation: {
      strictMessage: false,
      escapeHtml: false,
    },
    locales: [
      {
        code: 'en-US',
        files: [
          'en-US_kanban.json',
          'en-US_monaco.json',
          'en-US_wysiwyg.json',
        ],
      },
      {
        code: 'cs-CZ',
        files: [
          'cs-CZ_kanban.json',
          'cs-CZ_monaco.json',
          'cs-CZ_wysiwyg.json',
        ],
      },
    ],
  },

  eslint: {
    config: {
      standalone: false,
    },
  },
})
