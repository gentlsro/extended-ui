<script setup lang="ts">
import type { IMonacoAbbreviation } from '../types/monaco-abbreviation.type'
import type { IMonacoMention } from '../types/monaco-mention.type'
import type { IMonacoDiagnostic, IMonacoEditorEmits } from '../types/monaco-editor-emits.type'
import type { IMonacoEditorProps } from '../types/monaco-editor-props.type'
import type * as Monaco from 'monaco-editor'

import { MONACO_DARK_THEME, MONACO_LIGHT_THEME } from '../constants/monaco-theme-names.constant'

const props = withDefaults(defineProps<IMonacoEditorProps>(), {
  transformTw: true,
})
const emits = defineEmits<IMonacoEditorEmits>()
const modelValue = defineModel<string>()
const { isDark } = useTheme()

const el = ref<HTMLDivElement>()
const isLoaded = ref(false)
const monacoInstance = shallowRef<typeof Monaco>()
const monacoEditor = shallowRef<Monaco.editor.IStandaloneCodeEditor>()
const monacoEditorModel = shallowRef<Monaco.editor.ITextModel>()
let stopYamlSchemaWatch: (() => void) | undefined
let releaseProject: (() => void) | undefined
let abbreviationDisposable: Monaco.IDisposable | undefined
let mentionDisposable: Monaco.IDisposable | undefined
let markerDisposable: Monaco.IDisposable | undefined
let contentDisposable: Monaco.IDisposable | undefined
let focusDisposable: Monaco.IDisposable | undefined
let blurDisposable: Monaco.IDisposable | undefined
let cursorDisposable: Monaco.IDisposable | undefined
let overflowWidgetsEl: HTMLDivElement | undefined
let applyingValue = false
let transformingTwColors = false
let mountGeneration = 0
let previousCursorLineNumber: number | undefined
const dirtyLineNumbers = new Set<number>()
const TW_LIKE_COLOR_LITERAL = /(['"])([a-z][a-z0-9]*[.-](?:\d{1,3}|DEFAULT))\1/gi
const { getColor } = useColors()

const defaultModelUri = `file:///monaco-editor/${generateUUID()}/source.${getExtension(props.language)}`
const modelUri = computed(() => props.modelUri ?? defaultModelUri)

defineExpose({
  getMonaco: () => monacoInstance.value,
  getEditorInstance: () => monacoEditor.value,
  getWorkspace: () => undefined,
  getMonacoInstance: () => monacoInstance.value,
  getMonacoEditor: () => monacoEditor.value,
  getMonacoEditorModel: () => monacoEditorModel.value,
})

watch(isDark, value => {
  monacoInstance.value?.editor.setTheme(value ? MONACO_DARK_THEME : MONACO_LIGHT_THEME)
  syncOverflowWidgetsTheme()
})

watch(() => props.readonly, value => {
  monacoEditor.value?.updateOptions({ readOnly: value ?? false })
})

watch(() => props.language, language => {
  if (language && monacoInstance.value && monacoEditorModel.value) {
    monacoInstance.value.editor.setModelLanguage(monacoEditorModel.value, language)
    registerAbbreviations(props.abbreviations ?? [])
    registerMentions(props.mentions ?? [])
  }
})

watch(() => props.abbreviations, value => registerAbbreviations(value ?? []), { deep: true })
watch(() => props.mentions, value => registerMentions(value ?? []))

watch(modelValue, value => {
  const editorModel = monacoEditorModel.value
  const nextValue = value ?? ''
  if (!editorModel || editorModel.getValue() === nextValue) {
    return
  }
  applyingValue = true
  editorModel.setValue(nextValue)
  applyingValue = false
})

watch(() => props.declarations, () => void mountProject(), { deep: true })
watch(modelUri, () => void mountProject())

onMounted(() => void mountProject())
onUnmounted(disposeEditor)

async function mountProject() {
  if (!el.value || import.meta.server) {
    return
  }

  const generation = ++mountGeneration
  const [{ acquireMonacoProject, refreshMonacoModelDiagnostics }, { registerMonacoYamlSchema }] = await Promise.all([
    import('../functions/monaco-virtual-project.client'),
    import('../functions/load-monaco.client'),
  ])
  const project = await acquireMonacoProject({
    uri: modelUri.value,
    language: props.language ?? 'typescript',
    value: modelValue.value ?? '',
    declarations: props.declarations,
  })
  if (generation !== mountGeneration || !el.value) {
    project.release()

    return
  }

  const previousRelease = releaseProject
  releaseProject = project.release
  monacoInstance.value = project.monaco
  monacoEditorModel.value = project.model

  stopYamlSchemaWatch?.()
  stopYamlSchemaWatch = watch(
    () => props.language === 'yaml' ? props.yamlSchema : undefined,
    (schema, _, onCleanup) => {
      if (schema) {
        onCleanup(registerMonacoYamlSchema(project.model.uri.toString(), schema))
      }
    },
    { deep: true, immediate: true },
  )

  // Sync the current value after loading; reused models and pending loads can hold stale text.
  if (project.model.getValue() !== (modelValue.value ?? '')) {
    applyingValue = true
    project.model.setValue(modelValue.value ?? '')
    applyingValue = false
  }

  if (!monacoEditor.value) {
    overflowWidgetsEl = createOverflowWidgetsHost()
    monacoEditor.value = project.monaco.editor.create(el.value, {
      automaticLayout: true,
      fixedOverflowWidgets: true,
      fontFamily: '\'JetBrains Mono\', ui-monospace, \'SF Mono\', Menlo, Consolas, monospace',
      fontSize: 13,
      lineHeight: 20,
      lineNumbers: 'on',
      lineNumbersMinChars: 3,
      glyphMargin: false,
      minimap: { enabled: false },
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      renderLineHighlight: 'line',
      guides: { bracketPairs: 'active', indentation: true },
      scrollbar: { useShadows: false, verticalScrollbarSize: 10, horizontalScrollbarSize: 10 },
      padding: { top: 8, bottom: 8 },
      model: project.model,
      overflowWidgetsDomNode: overflowWidgetsEl,
      readOnly: props.readonly ?? false,
      theme: isDark.value ? MONACO_DARK_THEME : MONACO_LIGHT_THEME,
      formatOnPaste: true,
      formatOnType: true,
    })
    registerEvents()
  } else {
    monacoEditor.value.setModel(project.model)
  }
  previousCursorLineNumber = monacoEditor.value.getPosition()?.lineNumber
  dirtyLineNumbers.clear()
  setTimeout(() => {
    if (generation === mountGeneration && !project.model.isDisposed()) {
      void refreshMonacoModelDiagnostics(project.monaco, project.model, props.language ?? 'typescript')
    }
  }, 0)
  previousRelease?.()

  registerAbbreviations(props.abbreviations ?? [])
  registerMentions(props.mentions ?? [])
  emitDiagnostics()
  isLoaded.value = true
}

function createOverflowWidgetsHost() {
  // Filters and transforms on dialogs redefine the containing block for fixed descendants.
  // A body-level host keeps Monaco's viewport coordinates correct while allowing widgets to overflow.
  const host = document.createElement('div')
  host.classList.add('monaco-editor', 'monaco-overflow-widgets')
  host.style.position = 'fixed'
  host.style.top = '0'
  host.style.left = '0'
  host.style.width = '0'
  host.style.height = '0'
  host.style.zIndex = 'var(--zMax)'
  document.body.append(host)
  syncOverflowWidgetsTheme(host)

  return host
}

function syncOverflowWidgetsTheme(host = overflowWidgetsEl) {
  host?.classList.toggle('vs', !isDark.value)
  host?.classList.toggle('vs-dark', isDark.value)
}

function registerEvents() {
  const editor = monacoEditor.value
  const monaco = monacoInstance.value
  if (!editor || !monaco) {
    return
  }

  contentDisposable = editor.onDidChangeModelContent(event => {
    if (!applyingValue && !transformingTwColors && props.transformTw) {
      event.changes.forEach(change => {
        const insertedLineCount = change.text.split('\n').length
        for (
          let lineNumber = change.range.startLineNumber;
          lineNumber < change.range.startLineNumber + insertedLineCount;
          lineNumber++
        ) {
          dirtyLineNumbers.add(lineNumber)
        }
      })
    }
    if (!applyingValue && !props.emitOnBlur) {
      modelValue.value = editor.getValue()
    }

    // Typed mention characters open the suggestions explicitly: as a provider's `triggerCharacters` they are ignored
    // while another provider's session is pending (e.g. JSON's after `"`, `:` or a space)
    const isMentionTyped = !applyingValue
      && event.changes.length === 1
      && props.mentions?.some(mention => mention.char === event.changes[0]?.text)
    if (isMentionTyped) {
      editor.trigger('mention', 'editor.action.triggerSuggest', {})
    }
  })
  focusDisposable = editor.onDidFocusEditorWidget(() => emits('focus'))
  blurDisposable = editor.onDidBlurEditorWidget(() => {
    transformDirtyTwColors()
    if (props.emitOnBlur) {
      modelValue.value = editor.getValue()
    }
    emits('blur')
  })
  cursorDisposable = editor.onDidChangeCursorPosition(event => {
    const lineNumber = event.position.lineNumber
    if (previousCursorLineNumber !== lineNumber) {
      transformTwColorsOnLine(previousCursorLineNumber)
    }
    previousCursorLineNumber = lineNumber
  })
  markerDisposable = monaco.editor.onDidChangeMarkers(uris => {
    if (monacoEditorModel.value && uris.some(uri => uri.toString() === monacoEditorModel.value?.uri.toString())) {
      emitDiagnostics()
    }
  })
}

function transformDirtyTwColors() {
  Array.from(dirtyLineNumbers)
    .sort((a, b) => a - b)
    .forEach(transformTwColorsOnLine)
}

function transformTwColorsOnLine(lineNumber?: number) {
  const editor = monacoEditor.value
  const editorModel = monacoEditorModel.value
  const monaco = monacoInstance.value
  if (
    !props.transformTw
    || !lineNumber
    || !dirtyLineNumbers.delete(lineNumber)
    || !editor
    || !editorModel
    || !monaco
    || lineNumber > editorModel.getLineCount()
  ) {
    return
  }

  const line = editorModel.getLineContent(lineNumber)
  const edits: Monaco.editor.IIdentifiedSingleEditOperation[] = []

  for (const match of line.matchAll(TW_LIKE_COLOR_LITERAL)) {
    const [literal, quote, token] = match
    if (match.index === undefined || !quote || !token) {
      continue
    }

    const hex = getColor(token.replaceAll('-', '.'), undefined, true)
    if (typeof hex !== 'string') {
      continue
    }

    const startColumn = match.index + 1
    edits.push({
      range: new monaco.Range(
        lineNumber,
        startColumn,
        lineNumber,
        startColumn + literal.length,
      ),
      text: `${quote}${hex}${quote}`,
    })
  }

  if (edits.length === 0) {
    return
  }

  transformingTwColors = true
  try {
    editor.pushUndoStop()
    editor.executeEdits('transform-tw-colors', edits)
    editor.pushUndoStop()
  } finally {
    transformingTwColors = false
  }
}

function registerAbbreviations(abbreviations: IMonacoAbbreviation[]) {
  abbreviationDisposable?.dispose()
  const monaco = monacoInstance.value
  const editorModel = monacoEditorModel.value
  if (!monaco || !editorModel || abbreviations.length === 0) {
    return
  }

  const uri = editorModel.uri.toString()
  abbreviationDisposable = monaco.languages.registerCompletionItemProvider(editorModel.getLanguageId(), {
    provideCompletionItems(model, position) {
      if (model.uri.toString() !== uri) {
        return { suggestions: [] }
      }
      const word = model.getWordUntilPosition(position)

      return {
        suggestions: abbreviations
          .filter(abbreviation => abbreviation.trigger.startsWith(word.word))
          .map(abbreviation => ({
            filterText: abbreviation.trigger,
            insertText: abbreviation.expansion,
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            kind: monaco.languages.CompletionItemKind.Snippet,
            label: abbreviation.label ?? abbreviation.trigger,
            range: {
              endColumn: word.endColumn,
              endLineNumber: position.lineNumber,
              startColumn: word.startColumn,
              startLineNumber: position.lineNumber,
            },
          })),
      }
    },
  })
}

function registerMentions(mentions: IMonacoMention[]) {
  mentionDisposable?.dispose()
  const monaco = monacoInstance.value
  const editorModel = monacoEditorModel.value
  if (!monaco || !editorModel || mentions.length === 0) {
    return
  }

  const uri = editorModel.uri.toString()
  mentionDisposable = monaco.languages.registerCompletionItemProvider(editorModel.getLanguageId(), {
    provideCompletionItems(model, position) {
      if (model.uri.toString() !== uri) {
        return { suggestions: [] }
      }

      const textBefore = model.getLineContent(position.lineNumber).slice(0, position.column - 1)

      // The nearest character with nothing but a typed filter (no whitespace) between it and the cursor
      const match = mentions
        .map(mention => ({ mention, index: textBefore.lastIndexOf(mention.char) }))
        .filter(({ index }) => index !== -1 && !/\s/.test(textBefore.slice(index + 1)))
        .sort((a, b) => b.index - a.index)[0]

      if (!match) {
        return { suggestions: [] }
      }

      const { mention, index } = match
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: index + 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      }

      return {
        suggestions: mention.getOptions().map((option, optionIndex) => ({
          label: { label: option.label, description: option.detail },
          filterText: `${mention.char}${option.label}`,
          // Plain text: serialized options may hold `$` (e.g. `$t('key')`), which a snippet would read as a tab stop
          insertText: mention.serialize(option),
          kind: monaco.languages.CompletionItemKind.Reference,
          sortText: String(optionIndex).padStart(6, '0'),
          range,
        })),
      }
    },
  })
}

function emitDiagnostics() {
  const monaco = monacoInstance.value
  const editorModel = monacoEditorModel.value
  if (!monaco || !editorModel) {
    return
  }

  emits('diagnostics', monaco.editor.getModelMarkers({ resource: editorModel.uri })
    .filter(marker => String(marker.code) !== '2307')
    .map(marker => normalizeMarker(monaco, marker)))
}

function normalizeMarker(monaco: typeof Monaco, marker: Monaco.editor.IMarker): IMonacoDiagnostic {
  const severityByValue: Record<number, IMonacoDiagnostic['severity']> = {
    [monaco.MarkerSeverity.Error]: 'error',
    [monaco.MarkerSeverity.Warning]: 'warning',
    [monaco.MarkerSeverity.Info]: 'info',
    [monaco.MarkerSeverity.Hint]: 'hint',
  }

  return {
    code: marker.code?.toString(),
    message: marker.message,
    severity: severityByValue[marker.severity] ?? 'info',
    startLineNumber: marker.startLineNumber,
    startColumn: marker.startColumn,
    endLineNumber: marker.endLineNumber,
    endColumn: marker.endColumn,
  }
}

function disposeEditor() {
  mountGeneration++
  stopYamlSchemaWatch?.()
  abbreviationDisposable?.dispose()
  mentionDisposable?.dispose()
  markerDisposable?.dispose()
  contentDisposable?.dispose()
  focusDisposable?.dispose()
  blurDisposable?.dispose()
  cursorDisposable?.dispose()
  monacoEditor.value?.dispose()
  overflowWidgetsEl?.remove()
  overflowWidgetsEl = undefined
  releaseProject?.()
}

function getExtension(language?: string) {
  return ({ javascript: 'js', typescript: 'ts', json: 'json', jsonc: 'jsonc', yaml: 'yaml', css: 'css', html: 'html', sql: 'sql' } as Record<string, string>)[language ?? 'typescript'] ?? 'txt'
}

async function formatCode() {
  await monacoEditor.value
    ?.getAction('editor.action.formatDocument')
    ?.run()

  modelValue.value = monacoEditor.value?.getValue() ?? ''
}
</script>

<template>
  <div
    ref="el"
    class="monaco-editor group"
    tabindex="0"
    :class="{ 'is-loaded': isLoaded }"
    @focus="monacoEditor?.focus()"
  >
    <LoaderBlock
      v-if="!isLoaded"
      size="lg"
    />

    <!-- Format: a small corner button, out of the way of the code; read-only text has nothing to format -->
    <Btn
      v-if="!readonly"
      class="monaco-editor__format"
      icon="i-material-symbols:format-ink-highlighter-rounded"
      size="xs"
      :aria-label="$t('monaco.format')"
      :tooltip="{ label: $t('monaco.formatHint') }"
      @click="formatCode"
    />
  </div>
</template>

<style scoped lang="scss">
.monaco-editor {
  overflow: auto;
  border-radius: var(--radius-custom);

  &:not(.is-loaded) {
    display: flex;
    flex-grow: 1;
    align-items: center;
    justify-content: center;
  }

  &__format {
    position: absolute !important;
    right: calc(var(--spacing) * 4);
    bottom: calc(var(--spacing) * 2);
    z-index: 10;
    border-radius: var(--radius-custom);
    border-style: solid;
    border-width: 1px;
    border-color: light-dark(rgb(var(--color-border-rgb, 212 212 212)), rgb(var(--color-border-rgb, 82 82 82)));
    background-color: color-mix(in srgb, #fff 80%, transparent);
    @supports (color: color-mix(in lab, red, red)) {
      background-color: color-mix(in oklab, var(--color-white) 80%, transparent);
    }
    opacity: 0%;
    --tw-backdrop-blur: blur(var(--blur-sm));
    -webkit-backdrop-filter: var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,)
      var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,)
      var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);
    backdrop-filter: var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,)
      var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,)
      var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);
    transition-property: opacity;
    transition-timing-function: var(--tw-ease, var(--default-transition-timing-function));
    transition-duration: var(--tw-duration, var(--default-transition-duration));
    :is(:where(.group):focus-within &) {
      opacity: 100%;
    }
    :is(:where(.group):hover &) {
      @media (hover: hover) {
        opacity: 100%;
      }
    }
    &:where(.dark, .dark *) {
      background-color: color-mix(in srgb, oklch(13.44% 0 0) 80%, transparent);
      @supports (color: color-mix(in lab, red, red)) {
        background-color: color-mix(in oklab, var(--color-neutral-950) 80%, transparent);
      }
    }
  }
}
</style>
