<script setup lang="ts">
import { init, Workspace } from 'modern-monaco'
import { InMemoryFileSystem } from '../functions/in-memory-file-system'

// Types
import type { IMonacoEditorProps } from '../types/monaco-editor-props.type'
import type { IMonacoEditorEmits } from '../types/monaco-editor-emits.type'

// Functions
import { createDeclarationFiles } from '../functions/create-declarations'

const props = defineProps<IMonacoEditorProps>()
const emits = defineEmits<IMonacoEditorEmits>()

/** Monaco cancels in-flight tokenizer work on setModel and sometimes leaks `Canceled` as an unhandled rejection; suppress only that case. */
let monacoCanceledTrapRefCount = 0
let monacoCanceledTrapHandler: ((ev: PromiseRejectionEvent) => void) | undefined

function isMonacoCanceledReason(reason: unknown): boolean {
  if (reason && typeof reason === 'object' && 'name' in reason) {
    return (reason as { name: string }).name === 'Canceled'
  }

  return reason instanceof Error && reason.message === 'Canceled'
}

function registerMonacoCanceledTrap() {
  if (monacoCanceledTrapRefCount++ === 0) {
    monacoCanceledTrapHandler = (ev: PromiseRejectionEvent) => {
      if (isMonacoCanceledReason(ev.reason)) {
        ev.preventDefault()
      }
    }
    window.addEventListener('unhandledrejection', monacoCanceledTrapHandler)
  }
}

function unregisterMonacoCanceledTrap() {
  if (monacoCanceledTrapRefCount === 0) {
    return
  }
  if (--monacoCanceledTrapRefCount === 0 && monacoCanceledTrapHandler) {
    window.removeEventListener('unhandledrejection', monacoCanceledTrapHandler)
    monacoCanceledTrapHandler = undefined
  }
}

type IMonaco = Awaited<ReturnType<typeof init>>
type IEditorInstance = ReturnType<IMonaco['editor']['create']>

function getLanguageFileExtension(language?: string) {
  const fileExtensionByLanguage: Record<string, string> = {
    typescript: 'ts',
    javascript: 'js',
    json: 'json',
    jsonc: 'jsonc',
    yaml: 'yaml',
    css: 'css',
    html: 'html',
  }

  return fileExtensionByLanguage[language ?? ''] ?? 'txt'
}

const { isDark } = useTheme()

const isLoaded = ref(false)
const model = defineModel<string>()
/** Ignore content callbacks during programmatic setModel / setValue so parent `v-model` is not overwritten and `watch(model)` is not skipped. */
const applyingFromParent = ref(false)

const monacoEl = ref<HTMLDivElement>()
const monaco = shallowRef<IMonaco>()
const editorInstance = shallowRef<IEditorInstance>()
const editorModel = shallowRef<ReturnType<IMonaco['editor']['createModel']>>()

const editorId = generateUUID()
const declarationsFileName = `global-declarations-${editorId}.d.ts`

function entryPathForLanguage(language: string) {
  return `editor-source-${editorId}.${getLanguageFileExtension(language)}`
}

function uriPathToWorkspaceKey(path: string) {
  return path.startsWith('/') ? path.slice(1) : path
}

/** Initial workspace key; when `language` later needs a different extension, we migrate to a new file so URI language matches the buffer. */
const editorSourceFileName = entryPathForLanguage(props.language ?? 'typescript')

const workspaceRef = shallowRef<InstanceType<typeof Workspace>>()

/**
 * Resolved declarations — one merged global declarations file so the LSP worker
 * watches a single `.d.ts` and picks up changes incrementally (no destroy+recreate
 * needed, avoids the module-level LSP worker singleton issue).
 */
const declarationData = computed(() =>
  createDeclarationFiles(props.declarations ?? []),
)

/** Track workspace files written in the previous sync so we can delete stale ones. */
const workspaceFileNames = ref<Set<string>>(new Set())

async function syncDeclarationFiles() {
  const workspace = workspaceRef.value
  const monacoInst = monaco.value
  if (!workspace || !monacoInst) {
    return
  }

  const currentFiles = declarationData.value.files
  const currentNames = new Set(Object.keys(currentFiles))

  // Remove workspace files that are no longer in the declarations
  for (const fileName of workspaceFileNames.value) {
    if (!currentNames.has(fileName)) {
      workspace.fs.delete(fileName).catch(() => {})
      monacoInst.editor.getModel(monacoInst.Uri.file(`/${fileName}`))?.dispose()
    }
  }
  workspaceFileNames.value = currentNames

  // Write/update workspace files (bundled .d.ts for module resolution)
  for (const [fileName, fileContent] of Object.entries(currentFiles)) {
    await workspace.fs.writeFile(fileName, fileContent)
    const uri = monacoInst.Uri.file(`/${fileName}`)
    const mod = monacoInst.editor.getModel(uri)

    if (mod) {
      if (mod.getValue() !== fileContent) {
        mod.setValue(fileContent)
      }
    } else {
      monacoInst.editor.createModel(fileContent, 'typescript', uri)
    }
  }

  // Write merged global declarations — the LSP watches this file and re-checks
  // types when it changes.
  const mergedDeclarations = declarationData.value.declarations
    .flatMap(d => d ?? [])
    .join('\n')

  const globalContent = `declare global {\n${mergedDeclarations}\n}\n\nexport {}\n`
  const declarationsUri = monacoInst.Uri.file(`/${declarationsFileName}`)

  // Delete then re-create the declarations file so the LSP watcher sees
  // 'remove' (typesStore.remove, purges all old types) then 'create'
  // (typesStore.add, registers only current types).  A bare 'modify' can
  // leave stale type entries dangling in the worker.
  await workspace.fs.delete(declarationsFileName).catch(() => {})
  monacoInst.editor.getModel(declarationsUri)?.dispose()

  await workspace.fs.writeFile(declarationsFileName, globalContent)
  const newDeclarationsModel = monacoInst.editor.getModel(declarationsUri)

  if (newDeclarationsModel) {
    if (newDeclarationsModel.getValue() !== globalContent) {
      newDeclarationsModel.setValue(globalContent)
    }
  } else {
    monacoInst.editor.createModel(globalContent, 'typescript', declarationsUri)
  }
}

async function migrateEntryToLanguage(language: string) {
  const workspace = workspaceRef.value
  const monacoInst = monaco.value
  const editor = editorInstance.value
  const currentModel = editorModel.value
  if (!workspace || !monacoInst || !editor || !currentModel) {
    return
  }

  const nextKey = entryPathForLanguage(language)
  const currentKey = uriPathToWorkspaceKey(currentModel.uri.path)
  if (currentKey === nextKey) {
    applyingFromParent.value = true
    monacoInst.editor.setModelLanguage(currentModel, language)
    queueMicrotask(() => {
      applyingFromParent.value = false
    })

    return
  }

  await nextTick()
  await nextTick()

  applyingFromParent.value = true
  const oldModel = editorModel.value
  if (!oldModel) {
    applyingFromParent.value = false

    return
  }

  const snapshotText = () => model.value ?? editorModel.value?.getValue() ?? ''

  try {
    let text = snapshotText()
    await workspace.fs.writeFile(nextKey, text)
    text = snapshotText()

    const uri = monacoInst.Uri.file(`/${nextKey}`)
    let newModel = monacoInst.editor.getModel(uri)
    if (!newModel) {
      newModel = monacoInst.editor.createModel(text, undefined, uri)
    } else if (newModel.getValue() !== text) {
      newModel.setValue(text)
    }

    monacoInst.editor.setModelLanguage(newModel, language)
    editor.setModel(newModel)
    editor.updateOptions({ readOnly: props.readonly ?? false })
    editorModel.value = newModel
  } finally {
    queueMicrotask(() => {
      applyingFromParent.value = false
    })
  }

  requestAnimationFrame(() => {
    if (!oldModel.isDisposed()) {
      oldModel.dispose()
    }
    workspace.fs.delete(currentKey).catch(() => {})
  })
}

defineExpose({
  getMonaco: () => monaco.value,
  getEditorInstance: () => editorInstance.value,
})

// Watchers
watch(isDark, val => {
  monaco.value?.editor.setTheme(val ? 'one-dark-pro' : 'one-light')
})

watch(() => props.readonly, val => {
  editorInstance.value?.updateOptions({ readOnly: val ?? false })
})

watch(() => props.language, val => {
  if (!val || !editorInstance.value || !workspaceRef.value || !monaco.value) {
    return
  }
  void migrateEntryToLanguage(val)
})

watch(declarationData, () => {
  void syncDeclarationFiles()
}, { deep: true })

watch(model, val => {
  if (!editorModel.value) {
    return
  }

  const next = val ?? ''
  if (editorModel.value.getValue() === next) {
    return
  }

  applyingFromParent.value = true
  editorModel.value.setValue(next)
  queueMicrotask(() => {
    applyingFromParent.value = false
  })
})

// Lifecycle
onMounted(async () => {
  await nextTick()

  const { importMap, files } = declarationData.value

  const memFS = new InMemoryFileSystem()
  // Pre-write all files so the LSP worker finds them during init.
  // The declarations file MUST exist before init() or typesStore.load
  // fails silently and the LSP never watches it.
  await memFS.writeFile(editorSourceFileName, model.value ?? '')
  await memFS.writeFile(declarationsFileName, '')
  for (const [fileName, fileContent] of Object.entries(files)) {
    await memFS.writeFile(fileName, fileContent)
  }

  const workspace = new Workspace({
    name: `editor-${editorId}`,
    customFS: memFS,
    entryFile: editorSourceFileName,
  })
  workspaceRef.value = workspace

  monaco.value = await init({
    workspace,
    langs: ['html', 'javascript', 'typescript', 'yaml', 'json', 'jsonc', 'css'],
    themes: ['one-light', 'one-dark-pro'],
    lsp: {
      typescript: {
        importMap: { imports: importMap, scopes: {} },
        compilerOptions: {
          types: [declarationsFileName],
        },
      },
    },
  })

  monaco.value.editor.setTheme(isDark.value ? 'one-dark-pro' : 'one-light')

  await syncDeclarationFiles()

  editorInstance.value = monaco.value.editor.create(
    monacoEl.value as HTMLDivElement,
    {
      minimap: { enabled: true },
      automaticLayout: true,
      fontSize: 14,
      lineNumbers: 'on',
      readOnly: props.readonly ?? false,
      model: null,
    },
  )

  await workspace.fs.writeFile(editorSourceFileName, model.value ?? '')

  editorModel.value = await workspace.openTextDocument(editorSourceFileName, undefined, editorInstance.value)
  monaco.value.editor.setModelLanguage(editorModel.value, props.language ?? 'typescript')
  editorInstance.value.updateOptions({ readOnly: props.readonly ?? false })

  editorInstance.value.onDidChangeModelContent(() => {
    if (applyingFromParent.value) {
      return
    }
    if (props.emitOnBlur) {
      return
    }

    model.value = editorInstance.value!.getValue()
  })

  editorInstance.value.onDidFocusEditorWidget(() => emits('focus'))
  editorInstance.value.onDidBlurEditorWidget(() => {
    if (props.emitOnBlur && editorInstance.value) {
      const next = editorInstance.value.getValue()
      if (next !== (model.value ?? '')) {
        model.value = next
      }
    }
    emits('blur')
  })

  registerMonacoCanceledTrap()
  isLoaded.value = true
})

onUnmounted(() => {
  unregisterMonacoCanceledTrap()
  editorModel.value?.dispose()
  editorInstance.value?.dispose()
})
</script>

<template>
  <div
    ref="monacoEl"
    class="monaco-editor"
    :class="{ 'is-loaded': isLoaded }"
  >
    <LoaderBlock
      v-if="!isLoaded"
      size="lg"
    />
  </div>
</template>

<style scoped lang="scss">
.monaco-editor {
  @apply rounded-custom overflow-auto p-y-4;

  &:not(.is-loaded) {
    @apply flex flex-center grow;
  }
}
</style>
