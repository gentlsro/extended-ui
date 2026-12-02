import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker'
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker'
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker'
import TypeScriptWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker'
import YamlWorker from '../workers/monaco-yaml.worker?worker'
import type { MonacoYaml } from 'monaco-yaml'
import type * as Monaco from 'monaco-editor'

import { createMonacoYamlSchemaRegistry } from './monaco-yaml-schema-registry'
import { registerMonacoThemes } from './monaco-themes.client'

let monacoPromise: Promise<typeof Monaco> | undefined

let monacoYaml: MonacoYaml | undefined
let schemaRevision = 0

export const registerMonacoYamlSchema = createMonacoYamlSchemaRegistry(schemas => {
  // A Vue prop change releases and registers in the same tick. Restart the YAML worker once.
  const revision = ++schemaRevision
  queueMicrotask(() => {
    if (revision === schemaRevision) {
      void monacoYaml?.update({ schemas })
    }
  })
})

export function loadMonaco() {
  monacoPromise ??= initializeMonaco()

  return monacoPromise
}

async function initializeMonaco() {
  globalThis.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string) {
      if (label === 'typescript' || label === 'javascript') {
        return new TypeScriptWorker()
      }
      if (label === 'json') {
        return new JsonWorker()
      }
      if (label === 'css' || label === 'scss' || label === 'less') {
        return new CssWorker()
      }
      if (label === 'html' || label === 'handlebars' || label === 'razor') {
        return new HtmlWorker()
      }
      if (label === 'yaml') {
        return new YamlWorker()
      }

      return new EditorWorker()
    },
  }

  const [monaco, { configureMonacoYaml }] = await Promise.all([
    import('monaco-editor'),
    import('monaco-yaml'),
  ])

  registerMonacoThemes(monaco)

  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
    allowNonTsExtensions: true,
    allowSyntheticDefaultImports: true,
    esModuleInterop: true,
    module: monaco.languages.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
    noEmit: true,
    strict: true,
    target: monaco.languages.typescript.ScriptTarget.ESNext,
  })

  monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
    diagnosticCodesToIgnore: [2307],
    noSemanticValidation: false,
    noSyntaxValidation: false,
  })

  monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
    diagnosticCodesToIgnore: [2307],
    noSemanticValidation: false,
    noSyntaxValidation: false,
  })

  monacoYaml = configureMonacoYaml(monaco, {
    completion: true,
    format: { enable: true },
    hover: true,
    validate: true,
  })

  return monaco
}
