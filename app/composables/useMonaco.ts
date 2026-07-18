// Types
import type { IDisposable } from 'modern-monaco/editor-core'
import type { IMonacoAbbreviation } from '../types/monaco-abbreviation.type'
import type { IMonacoEditorProps } from '../types/monaco-editor-props.type'
import type { IMonacoEditorEmits } from '../types/monaco-editor-emits.type'

// Functions
import { useMonacoWorkspace } from './useMonacoWorkspace'
import { initMonacoEditor } from '../functions/init-monaco-editor'
import { initMonacoInstance } from '../functions/init-monaco-instance'
import { createDeclarationFiles } from '../functions/create-declarations'
import { writeMonacoGlobalDeclarations } from '../functions/write-monaco-global-declarations'
import { updateMonacoGlobalDeclarations } from '../functions/update-monaco-global-declarations'

// Constants
import { FILE_NAME_BY_LANGUAGE } from '../constants/file-name-by-language.constant'

function monacoWorkspaceKeyFromUriPath(path: string) {
  return path.startsWith('/') ? path.slice(1) : path
}

export function useMonaco(props: IMonacoEditorProps, emits: IMonacoEditorEmits) {
  // Store
  const { workspace } = useMonacoWorkspace()

  // Utils
  const instance = getCurrentInstance()
  const { isDark } = useTheme()

  // Declarations
  const globalDeclarationsString = ref('')

  const declarations = initRef({
    props,
    propName: 'declarations',
    instance,
  })

  const declarationsCalculated = computed(() => {
    return createDeclarationFiles(declarations.value ?? [])
  })

  watch(() => declarationsCalculated.value.declarations, declarationsArray => {
    globalDeclarationsString.value = declarationsArray.flat().join('\n')
  }, { immediate: true })

  // Layout
  const el = ref<HTMLDivElement>()
  const isLoaded = ref(false)
  const hasJustChanged = refAutoReset(false, 350)

  const isReadonly = initRef({
    props,
    propName: 'readonly',
    instance,
  }) as Ref<boolean>

  const language = initRef({
    props,
    propName: 'language',
    instance,
  }) as Ref<keyof typeof FILE_NAME_BY_LANGUAGE>

  const model = initRef({
    props,
    propName: 'modelValue',
    instance,
  }) as Ref<string>

  const abbreviations = initRef({
    props,
    propName: 'abbreviations',
    instance,
    defaultValue: [] as IMonacoAbbreviation[],
  }) as Ref<IMonacoAbbreviation[]>

  const theme = computed(() => {
    return isDark.value ? 'one-dark-pro' : 'vitesse-light'
  })

  // Monaco
  const monacoInstance = shallowRef<Awaited<ReturnType<typeof initMonacoInstance>>>()
  const monacoEditor = shallowRef<ReturnType<typeof initMonacoEditor>>()
  const monacoEditorModel = shallowRef<ReturnType<Awaited<ReturnType<typeof initMonacoInstance>>['editor']['createModel']>>()
  const abbreviationProviderDisposable = shallowRef<IDisposable>()

  function registerAbbreviationCompletionProvider() {
    abbreviationProviderDisposable.value?.dispose()
    abbreviationProviderDisposable.value = undefined

    const monacoInst = monacoInstance.value
    const editor = monacoEditor.value
    const currentModel = monacoEditorModel.value
    const items = abbreviations.value.filter(abbreviation => abbreviation.trigger.length > 0)

    if (!monacoInst || !editor || !currentModel || items.length === 0) {
      return
    }

    const modelPath = currentModel.uri.path

    abbreviationProviderDisposable.value = monacoInst.languages.registerCompletionItemProvider(
      currentModel.getLanguageId(),
      {
        triggerCharacters: Array.from(new Set(
          items.flatMap(abbreviation => abbreviation.trigger.split('')),
        )),
        provideCompletionItems(model, position) {
          const word = model.getWordUntilPosition(position)

          if (model.uri.path !== modelPath || !word.word) {
            return { suggestions: [] }
          }

          return {
            suggestions: items
              .filter(abbreviation => abbreviation.trigger.startsWith(word.word))
              .map(abbreviation => ({
                label: {
                  label: abbreviation.trigger,
                  description: abbreviation.label ?? abbreviation.trigger,
                },
                kind: monacoInst.languages.CompletionItemKind.Snippet,
                insertText: abbreviation.expansion,
                insertTextRules: monacoInst.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                range: {
                  startLineNumber: position.lineNumber,
                  endLineNumber: position.lineNumber,
                  startColumn: word.startColumn,
                  endColumn: word.endColumn,
                },
              })),
          }
        },
      },
    )

    editor.updateOptions({
      snippetSuggestions: 'top',
      suggest: { showSnippets: true, preview: true },
    })
  }

  function registerMonacoEvents() {
    if (!monacoEditor.value) {
      return
    }

    monacoEditor.value.onDidChangeModelContent(() => {
      hasJustChanged.value = true

      if (props.emitOnBlur || !monacoEditor.value) {
        return
      }

      model.value = monacoEditor.value.getValue()
    })

    monacoEditor.value.onDidFocusEditorWidget(() => {
      emits('focus')
    })

    monacoEditor.value.onDidBlurEditorWidget(() => {
      if (props.emitOnBlur && monacoEditor.value) {
        const next = monacoEditor.value.getValue()

        if (next !== (model.value ?? '')) {
          model.value = next
        }
      }

      emits('blur')
    })
  }

  async function migrateEditorEntryToLanguage(nextLanguage: keyof typeof FILE_NAME_BY_LANGUAGE) {
    const workspaceRef = workspace.value
    const monacoInst = monacoInstance.value
    const editor = monacoEditor.value
    const currentModel = monacoEditorModel.value
    if (!workspaceRef || !monacoInst || !editor || !currentModel) {
      return
    }

    const nextKey = FILE_NAME_BY_LANGUAGE[nextLanguage]
    const currentKey = monacoWorkspaceKeyFromUriPath(currentModel.uri.path)
    if (currentKey === nextKey) {
      monacoInst.editor.setModelLanguage(currentModel, nextLanguage)

      return
    }

    const snapshotText = () => model.value ?? editor.getValue() ?? ''
    let text = snapshotText()

    await workspaceRef.fs.writeFile(nextKey, text)
    text = snapshotText()

    const uri = monacoInst.Uri.file(`/${nextKey}`)
    let newModel = monacoInst.editor.getModel(uri)
    if (!newModel) {
      newModel = monacoInst.editor.createModel(text, undefined, uri)
    } else if (newModel.getValue() !== text) {
      newModel.setValue(text)
    }

    monacoInst.editor.setModelLanguage(newModel, nextLanguage)
    editor.setModel(newModel)
    editor.updateOptions({ readOnly: props.readonly ?? false })
    monacoEditorModel.value = newModel
    registerAbbreviationCompletionProvider()

    const oldModel = currentModel
    requestAnimationFrame(() => {
      if (!oldModel.isDisposed()) {
        oldModel.dispose()
      }
      workspaceRef.fs.delete(currentKey).catch(() => {})
    })
  }

  // Lifecycle
  watch(language, nextLanguage => {
    const resolved = (nextLanguage ?? 'typescript') as keyof typeof FILE_NAME_BY_LANGUAGE
    migrateEditorEntryToLanguage(resolved)
  })

  watch(abbreviations, () => {
    registerAbbreviationCompletionProvider()
  }, { deep: true })

  watch(theme, val => {
    monacoInstance.value?.editor.setTheme(val)
  })

  watchDebounced(model, val => {
    if (!monacoEditor.value || hasJustChanged.value) {
      return
    }

    monacoEditor.value.setValue(val)
  }, { debounce: 300 })

  watch(isReadonly, val => {
    if (!monacoEditor.value) {
      return
    }

    monacoEditor.value.updateOptions({ readOnly: val ?? false })
  })

  watch(globalDeclarationsString, async globalDeclarationsString => {
    if (workspace.value) {
      await updateMonacoGlobalDeclarations({
        workspace: workspace.value,
        globalDeclarationsString,
      })
    }
  })

  onMounted(async () => {
    await nextTick()

    if (!el.value) {
      return
    }

    await writeMonacoGlobalDeclarations({
      workspace: workspace.value,
      declarations: globalDeclarationsString.value,
    })

    monacoInstance.value = await initMonacoInstance({
      workspace: workspace.value,
      initOptions: { defaultTheme: theme.value },
    })

    monacoInstance.value?.editor.setTheme(theme.value)

    monacoEditor.value = initMonacoEditor({
      el: el.value,
      monacoInstance: monacoInstance.value,
    })

    await workspace.value.fs.writeFile(
      FILE_NAME_BY_LANGUAGE[language.value ?? 'typescript'],
      model.value ?? '',
    )
    monacoEditorModel.value = await workspace.value.openTextDocument(
      FILE_NAME_BY_LANGUAGE[language.value ?? 'typescript'],
      undefined,
      monacoEditor.value,
    )
    monacoInstance.value?.editor.setModelLanguage(
      monacoEditorModel.value,
      props.language ?? 'typescript',
    )
    monacoEditor.value?.updateOptions({ readOnly: props.readonly ?? false })

    registerMonacoEvents()
    registerAbbreviationCompletionProvider()
    isLoaded.value = true
  })

  onUnmounted(() => {
    abbreviationProviderDisposable.value?.dispose()
    monacoEditor.value?.dispose()
    monacoEditorModel.value?.dispose()
  })

  return {
    el,
    isLoaded,

    workspace,
    monacoInstance,
    monacoEditor,
    monacoEditorModel,
  }
}
