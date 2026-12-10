<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'
import type { CSSProperties } from 'vue'

import type { IWysiwygProps } from '../types/wysiwyg-props.type'
import type { IWysiwygEmits } from '../types/wysiwyg-emits.type'

import { useWysiwygStore, WYSIWYG_INJECTION_KEY } from '../stores/wysiwyg.store'

import { useInlineRichFormatting } from '../composables/useInlineRichFormatting'

import { WYSIWYG_DEFAULT_PROPS } from '../constants/wysiwyg-default-props.constant'
import { WYSIWYG_INLINE_SCOPE_CLASS } from '../constants/wysiwyg-inline-scope.constant'

/**
 * Plain-text editor with mentions: one paragraph with line breaks, no formatting
 *
 * The model is plain text; mentions with a `text` config are stored in their text form. The `inlineRich` preset adds
 * formatting, stored as inline HTML, through the exposed `formatting` (controls of the host app, marked with
 * `WYSIWYG_INLINE_SCOPE_CLASS`: the focus in them does not end editing).
 */
type IWysiwygInlineProps = Pick<
  IWysiwygProps,
  | 'modelValue'
  | 'contentType'
  | 'preset'
  | 'mentions'
  | 'placeholder'
  | 'readonly'
  | 'emptyValue'
  | 'extensions'
  | 'emitOnBlur'
  | 'singleLine'
  | 'autofocus'
> & {
  ui?: {
    contentClass?: () => ClassType
    contentStyle?: () => CSSProperties
    mentionClass?: NonNullable<IWysiwygProps['ui']>['mentionClass']
    mentionStyle?: () => CSSProperties
  }
}

const props = withDefaults(defineProps<IWysiwygInlineProps>(), {
  contentType: 'text',
  preset: 'inline',
  emptyValue: '',
})

const emits = defineEmits<IWysiwygEmits>()

const uuid = generateUUID()
provideLocal(WYSIWYG_INJECTION_KEY, uuid)

const store = useWysiwygStore({ wysiwygProps: props }) as ReturnType<typeof useWysiwygStore>

const {
  editor,
  commit,
  emits: storeEmits,
  mentionClass: mentionClassStore,
  mentionStyle: mentionStyleStore,
} = store

storeEmits.value.submit = payload => emits('submit', payload)
storeEmits.value.blur = event => {
  // The focus went into the formatting controls (an input of the host's panel): editing goes on until it leaves them
  if (props.preset === 'inlineRich' && isInScope(event?.relatedTarget ?? lastPointerDownTarget)) {
    watchScopeFocus()

    return
  }

  emits('blur')
}

const rootEl = useTemplateRef('rootEl')
let stopScopeFocusWatch: (() => void) | undefined

// A press that takes the focus to nothing focusable (a swatch of a colour menu) has no `relatedTarget`: the press tells
// where it went
let lastPointerDownTarget: EventTarget | null = null

if (props.preset === 'inlineRich') {
  useEventListener(document, 'pointerdown', (event: PointerEvent) => {
    lastPointerDownTarget = event.target
  }, { capture: true })
}

/** The formatting controls, or a menu one of them opened */
function isInScope(target?: EventTarget | null) {
  return target instanceof Element && !!target.closest(`.${WYSIWYG_INLINE_SCOPE_CLASS}, .floating-element`)
}

function watchScopeFocus() {
  stopScopeFocusWatch?.()
  stopScopeFocusWatch = useEventListener(document, 'focusout', (event: FocusEvent) => {
    if (isInScope(event.relatedTarget ?? lastPointerDownTarget)) {
      return
    }

    stopScopeFocusWatch?.()
    stopScopeFocusWatch = undefined

    // Back in the editor: its own blur ends editing later
    if (!(event.relatedTarget instanceof Node && rootEl.value?.contains(event.relatedTarget))) {
      emits('blur')
    }
  }, { capture: true })
}

onBeforeUnmount(() => stopScopeFocusWatch?.())

const formatting = props.preset === 'inlineRich' ? useInlineRichFormatting(() => editor.value) : undefined

const contentClass = computed(() => {
  return props.ui?.contentClass?.()
})

const contentStyle = computed(() => {
  return props.ui?.contentStyle?.()
})

const mentionClass = computed(() => {
  const defaults = WYSIWYG_DEFAULT_PROPS.ui.mentionClass()

  return props.ui?.mentionClass?.({ defaults }) ?? defaults.all
})

const mentionStyle = computed(() => {
  return props.ui?.mentionStyle?.()
})

syncRefs(mentionClass, mentionClassStore)
syncRefs(mentionStyle, mentionStyleStore)

defineExpose({
  getEditor: () => editor.value,
  formatting,
  commit: () => commit(),
  focus: (args?: { position?: 'start' | 'end' | 'all' | number }) => {
    const { position = 'end' } = args ?? {}

    editor.value?.commands.focus(position)
  },
})
</script>

<template>
  <div
    ref="rootEl"
    class="wysiwyg-inline"
    :class="{ 'is-rich': preset === 'inlineRich' }"
    data-testid="wysiwyg-inline"
  >
    <EditorContent
      :editor
      :class="contentClass"
      :style="contentStyle"
    />

    <WysiwygMentionPicker />
  </div>
</template>

<style lang="scss" scoped>
.wysiwyg-inline {
  :deep(.tiptap) {
    outline-style: none;
  }

  :deep(p) {
    margin: 0px;
  }

  // A stored line break of a single-line editor, shown in the line
  :deep(.wysiwyg-line-break) {
    padding-inline: calc(var(--spacing) * 0.5);
    color: light-dark(rgb(var(--color-text-muted-rgb, 82 82 82)), rgb(var(--color-text-muted-rgb, 163 163 163)));
    letter-spacing: 0.025em;
    font-size: 0.875rem;
    line-height: 1.25rem;

    // (the caption's own line height would make the line taller than a field without a break)
    line-height: 1;
  }

  // Mention node views are top-aligned by default; on a text line they belong on the baseline
  :deep(.wysiwyg-mention) {
    vertical-align: baseline;
  }

  // The rich preset draws its selection (see `inlineRichSelection`): a light tint with an underline, which keeps the
  // text's colour readable and stays while the focus is in the formatting controls
  &.is-rich {
    :deep(.tiptap ::selection) {
      background: transparent;
    }

    :deep(.wysiwyg-selection) {
      background: rgb(139 92 246 / 0.2);
      box-shadow: inset 0 -2px 0 rgb(139 92 246);
    }

    :deep(.wysiwyg-selection.is-quiet) {
      background: transparent;
    }
  }

  :deep(.tiptap[contenteditable='true'] p.is-editor-empty:first-child::before) {
    color: #9ca3af;
    content: attr(data-placeholder);
    float: left;
    height: 0;
    pointer-events: none;
  }
}
</style>
