<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'
import type { CSSProperties } from 'vue'

// Types
import type { IWysiwygProps } from '../types/wysiwyg-props.type'
import type { IWysiwygEmits } from '../types/wysiwyg-emits.type'

// Stores
import { useWysiwygStore, WYSIWYG_INJECTION_KEY } from '../stores/wysiwyg.store'

// Constants
import { WYSIWYG_DEFAULT_PROPS } from '../constants/wysiwyg-default-props.constant'

/**
 * Plain-text editor with mentions: one paragraph with line breaks, no formatting
 *
 * The model is plain text; mentions with a `text` config are stored in their text form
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

// Init
const uuid = generateUUID()
provideLocal(WYSIWYG_INJECTION_KEY, uuid)

// Store
const store = useWysiwygStore({ wysiwygProps: props }) as ReturnType<typeof useWysiwygStore>

const {
  editor,
  commit,
  emits: storeEmits,
  mentionClass: mentionClassStore,
  mentionStyle: mentionStyleStore,
} = store

storeEmits.value.submit = payload => emits('submit', payload)
storeEmits.value.blur = () => emits('blur')

// Styles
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
  commit: () => commit(),
  focus: (args?: { position?: 'start' | 'end' | 'all' | number }) => {
    const { position = 'end' } = args ?? {}

    editor.value?.commands.focus(position)
  },
})
</script>

<template>
  <div
    class="wysiwyg-inline"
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
    @apply outline-none;
  }

  :deep(p) {
    @apply m-0;
  }

  // A stored line break of a single-line editor, shown in the line
  :deep(.wysiwyg-line-break) {
    @apply text-caption p-x-0.5;

    // (the caption's own line height would make the line taller than a field without a break)
    line-height: 1;
  }

  // Mention node views are top-aligned by default; on a text line they belong on the baseline
  :deep(.wysiwyg-mention) {
    @apply align-baseline;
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
