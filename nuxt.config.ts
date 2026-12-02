// @unocss-include
import { readFile } from 'node:fs/promises'
import { resolve } from 'pathe'

const monacoEsmPath = resolve(import.meta.dirname, 'node_modules/monaco-editor/esm/vs')

// Monaco 0.54 references maps omitted from its package; Vite reads them before transform hooks run.
const monacoFilesWithMissingSourceMaps = [
  '/monaco-editor/esm/vs/base/browser/dompurify/dompurify.js',
  '/monaco-editor/esm/vs/base/common/marked/marked.js',
]

function stripMissingMonacoSourceMaps() {
  return {
    name: 'extended-ui:strip-missing-monaco-source-maps',
    apply: 'serve' as const,
    enforce: 'pre' as const,
    async load(id: string) {
      const filePath = id.split('?')[0]?.replaceAll('\\', '/')

      if (!filePath || !monacoFilesWithMissingSourceMaps.some(path => filePath.endsWith(path))) {
        return
      }

      const code = await readFile(filePath, 'utf8')
      const sourceMapCommentIndex = code.lastIndexOf('\n//# sourceMappingURL=')

      return sourceMapCommentIndex === -1
        ? code
        : `${code.slice(0, sourceMapCommentIndex)}\n`
    },
  }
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

  future: {
    compatibilityVersion: 5,
  },

  vite: {
    plugins: [stripMissingMonacoSourceMaps()],
    resolve: {
      alias: {
        'monaco-editor/esm/vs': monacoEsmPath,
      },
    },
    optimizeDeps: {
      exclude: ['monaco-editor'],
      include: [
        '@floating-ui/dom',
        '@floating-ui/vue',
        '@gentl/extended-ui > @shikijs/themes/one-dark-pro',
        '@gentl/extended-ui > @shikijs/themes/one-light',
        '@gentl/extended-ui > @tiptap/core',
        '@gentl/extended-ui > @tiptap/extension-code',
        '@gentl/extended-ui > @tiptap/extension-details',
        '@gentl/extended-ui > @tiptap/extension-file-handler',
        '@gentl/extended-ui > @tiptap/extension-heading',
        '@gentl/extended-ui > @tiptap/extension-horizontal-rule',
        '@gentl/extended-ui > @tiptap/extension-image',
        '@gentl/extended-ui > @tiptap/extension-link',
        '@gentl/extended-ui > @tiptap/extension-list',
        '@gentl/extended-ui > @tiptap/extension-placeholder',
        '@gentl/extended-ui > @tiptap/extension-text-align',
        '@gentl/extended-ui > @tiptap/extension-text-style',
        '@gentl/extended-ui > @tiptap/markdown',
        '@gentl/extended-ui > @tiptap/pm/state',
        '@gentl/extended-ui > @tiptap/starter-kit',
        '@gentl/extended-ui > @tiptap/vue-3',
        '@gentl/extended-ui > @typescript/ata',
        // Bundle the YAML worker's CommonJS dependencies before the dev server serves it as ESM.
        '@gentl/extended-ui > monaco-yaml/yaml.worker.js',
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
