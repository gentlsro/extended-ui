// @unocss-include

const monacoImportMap = {
  imports: {
    'modern-monaco/editor-core': 'https://esm.sh/modern-monaco@0.4.0/editor-core?deps=typescript@6.0.3&target=es2022',
    'modern-monaco/lsp': 'https://esm.sh/modern-monaco@0.4.0/lsp?deps=typescript@6.0.3&target=es2022',
    'typescript': 'https://esm.sh/typescript@6.0.3?target=es2022',
  },
}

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

  app: {
    head: {
      script: [{
        id: 'monaco-cdn-import-map',
        type: 'importmap',
        innerHTML: JSON.stringify(monacoImportMap),
        tagPosition: 'head',
      }],
    },
  },

  future: {
    compatibilityVersion: 5,
  },

  vite: {
    optimizeDeps: {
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
        'modern-monaco',
        'modern-monaco/workspace',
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
