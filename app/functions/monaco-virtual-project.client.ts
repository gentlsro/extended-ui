import type { IMonacoDeclaration } from '../types/monaco-declaration.type'
import type * as Monaco from 'monaco-editor'

import { createDeclarationFiles } from './create-declarations'
import { acquireMonacoTypes } from './monaco-type-acquisition.client'
import { loadMonaco } from './load-monaco.client'

type IProjectEntry = {
  model: Monaco.editor.ITextModel
  declarationModels: Map<string, Monaco.editor.ITextModel>
  references: number
}

const projects = new Map<string, IProjectEntry>()
// Several source models may import the same workspace file. The file lives until the final project releases it.
const declarationModels = new Map<string, { model: Monaco.editor.ITextModel, references: number }>()
export async function acquireMonacoProject(options: {
  uri: string
  language: string
  value: string
  declarations?: IMonacoDeclaration[]
}) {
  const monaco = await loadMonaco()
  let project = projects.get(options.uri)

  if (!project) {
    const uri = monaco.Uri.parse(options.uri)
    project = {
      model: monaco.editor.getModel(uri) ?? monaco.editor.createModel(options.value, 'plaintext', uri),
      declarationModels: new Map(),
      references: 0,
    }

    projects.set(options.uri, project)
  }

  project.references++
  updateMonacoProject(project, monaco, options)
  await waitForLanguageService(monaco, options.language)

  return {
    monaco,
    model: project.model,
    release: () => releaseMonacoProject(options.uri),
  }
}

export async function createHeadlessMonacoProject(options: {
  uri: string
  language?: string
  value: string
  declarations?: IMonacoDeclaration[]
}) {
  return acquireMonacoProject({ language: 'typescript', ...options })
}

async function waitForLanguageService(monaco: typeof Monaco, language: string) {
  const getWorker = language === 'typescript'
    ? monaco.languages.typescript.getTypeScriptWorker
    : language === 'javascript'
      ? monaco.languages.typescript.getJavaScriptWorker
      : undefined

  if (!getWorker) {
    return
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await getWorker()

      return
    } catch (error) {
      const isRegistrationRace = error === 'TypeScript not registered!'
        || error === 'JavaScript not registered!'
      if (!isRegistrationRace) {
        throw error
      }
      await new Promise(resolve => setTimeout(resolve, 0))
    }
  }

  throw new Error(`Monaco ${language} language service did not register`)
}

function updateMonacoProject(
  project: IProjectEntry,
  monaco: typeof Monaco,
  options: { language: string, value: string, declarations?: IMonacoDeclaration[] },
) {
  if (project.model.getValue() !== options.value) {
    project.model.setValue(options.value)
  }

  const declarationData = createDeclarationFiles(options.declarations ?? [])
  const basePath = project.model.uri.path.slice(0, project.model.uri.path.lastIndexOf('/'))
  const files = {
    'global.d.ts': `declare global {\n${declarationData.declarations.flat().join('\n')}\n}\nexport {}\n`,
    ...declarationData.files,
  }
  const currentUris = new Set<string>()

  for (const [fileName, content] of Object.entries(files)) {
    const uri = monaco.Uri.parse(`${project.model.uri.scheme}://${project.model.uri.authority}${basePath}/${fileName}`)
    currentUris.add(uri.toString())
    let declarationModel = project.declarationModels.get(uri.toString())
    if (!declarationModel) {
      let shared = declarationModels.get(uri.toString())
      if (!shared) {
        shared = {
          model: monaco.editor.getModel(uri) ?? monaco.editor.createModel(content, 'typescript', uri),
          references: 0,
        }
        declarationModels.set(uri.toString(), shared)
      }
      shared.references++
      declarationModel = shared.model
    }
    if (declarationModel.getValue() !== content) {
      declarationModel.setValue(content)
    }
    project.declarationModels.set(uri.toString(), declarationModel)
  }

  for (const [uri] of project.declarationModels) {
    if (!currentUris.has(uri)) {
      releaseDeclarationModel(uri)
      project.declarationModels.delete(uri)
    }
  }

  monaco.editor.setModelLanguage(project.model, options.language)
  void acquireMonacoTypes(monaco, declarationData.typePackages)
}

export async function refreshMonacoModelDiagnostics(
  monaco: typeof Monaco,
  model: Monaco.editor.ITextModel,
  language: string,
) {
  if (language !== 'javascript' && language !== 'typescript') {
    return
  }

  const getWorker = language === 'typescript'
    ? monaco.languages.typescript.getTypeScriptWorker
    : monaco.languages.typescript.getJavaScriptWorker
  let diagnostics: Monaco.languages.typescript.Diagnostic[]
  try {
    const workerFactory = await getWorker()
    if (model.isDisposed()) {
      return
    }
    const worker = await workerFactory(model.uri)
    diagnostics = [
      ...await worker.getSyntacticDiagnostics(model.uri.toString()),
      ...await worker.getSemanticDiagnostics(model.uri.toString()),
    ]
  } catch (error) {
    // The editor can unmount (e.g. a keyed remount on a language switch) while the worker still answers for its model.
    // The worker then no longer knows the file: "Could not find source file". Nothing is left to mark in that case.
    if (model.isDisposed() || String((error as Error)?.message ?? error).includes('Could not find source file')) {
      return
    }
    throw error
  }
  if (model.isDisposed()) {
    return
  }

  monaco.editor.setModelMarkers(model, language, diagnostics
    .filter(diagnostic => diagnostic.code !== 2307)
    .map(diagnostic => {
      const start = model.getPositionAt(diagnostic.start ?? 0)
      const end = model.getPositionAt((diagnostic.start ?? 0) + (diagnostic.length ?? 1))

      return {
        code: String(diagnostic.code),
        message: flattenDiagnosticMessage(diagnostic.messageText),
        severity: diagnostic.category === 0
          ? monaco.MarkerSeverity.Warning
          : diagnostic.category === 2
            ? monaco.MarkerSeverity.Hint
            : diagnostic.category === 3
              ? monaco.MarkerSeverity.Info
              : monaco.MarkerSeverity.Error,
        startLineNumber: start.lineNumber,
        startColumn: start.column,
        endLineNumber: end.lineNumber,
        endColumn: end.column,
      }
    }))
}

function flattenDiagnosticMessage(message: string | { messageText: string, next?: any[] }): string {
  if (typeof message === 'string') {
    return message
  }

  return [
    message.messageText,
    ...(message.next ?? []).map(flattenDiagnosticMessage),
  ].join(' ')
}

function releaseMonacoProject(uri: string) {
  const project = projects.get(uri)
  if (!project || --project.references > 0) {
    return
  }

  project.model.dispose()
  for (const uri of project.declarationModels.keys()) {
    releaseDeclarationModel(uri)
  }
  projects.delete(uri)
}

function releaseDeclarationModel(uri: string) {
  const shared = declarationModels.get(uri)!
  if (--shared.references === 0) {
    shared.model.dispose()
    declarationModels.delete(uri)
  }
}
