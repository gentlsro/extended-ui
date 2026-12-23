import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { defu } from 'defu'
import { dirname, resolve } from 'pathe'

const uiRevision = 'f54b4aed4c2dac72da6952f8727ad7f5c494deb6'
const hasUiLib = existsSync(resolve(import.meta.dirname, '../UI/nuxt.config.ts'))

// Monaco is installed by the app (or by this layer when it runs on its own), so resolve it from here.
const monacoEsmPath = resolve(dirname(createRequire(import.meta.url).resolve('monaco-editor/package.json')), 'esm/vs')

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
  extends: hasUiLib
    ? ['../UI']
    : [
        [
          `github:gentlsro/UI#${uiRevision}`,
          // Resolve the downloaded layer's packages through the same installation as Extended UI.
          {
            giget: {
              dir: resolve(import.meta.dirname, `./.cache/gentl/ui-${uiRevision}`),
              force: true,
            },
          },
        ],
      ],

  $meta: {
    name: 'extended-ui',
  },

  components: {
    dirs: [
      {
        path: './components',
        pathPrefix: false,
        extensions: ['vue'],
      },
    ],
  },

  hooks: {
    ready(nuxt) {
      // Consuming apps choose their own compiler and mapper.
      if (nuxt.options.rootDir !== import.meta.dirname) {
        return
      }

      // Vue still needs the JS compiler to resolve imported prop types.
      const require = createRequire(import.meta.url)

      require('vue/compiler-sfc').registerTS(() => require('typescript-browser'))

      // Share Vue's type augmentations across Bun's TypeScript 6 and 7 peer installations.
      const vuePath = dirname(require.resolve('vue/package.json'))

      nuxt.options.typescript.appTsConfig = defu({
        compilerOptions: {
          paths: {
            vue: [vuePath],
          },
        },
        contentMappers: [
          {
            package: '@vue/content-mapper',
            include: ['../../UI/app/components/Table/Table.vue'],
            options: { inferTemplateDollarSlots: true },
          },
          {
            package: '@vue/content-mapper',
            include: ['../**/*', '../../UI/**/*', '../../Utilities/**/*'],
          },
        ],
      }, nuxt.options.typescript.appTsConfig)
    },
  },

  vite: {
    plugins: [
      stripMissingMonacoSourceMaps(),
    ],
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
        '@shikijs/themes/one-dark-pro',
        '@shikijs/themes/one-light',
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
        '@typescript/ata',
        // Bundle the YAML worker's CommonJS dependencies before the dev server serves it as ESM.
        'monaco-yaml/yaml.worker.js',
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
})
