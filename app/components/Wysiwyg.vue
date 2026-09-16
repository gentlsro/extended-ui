<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'

// Types
import type { IWysiwygProps } from '../types/wysiwyg-props.type'
import type { IWysiwygEmits } from '../types/wysiwyg-emits.type'

// Functions
import { extractMentions } from '../functions/extract-mentions'

// Stores
import { useWysiwygStore, WYSIWYG_INJECTION_KEY } from '../stores/wysiwyg.store'

// Constants
import { WYSIWYG_DEFAULT_PROPS } from '../constants/wysiwyg-default-props.constant'

const props = withDefaults(defineProps<IWysiwygProps>(), {
  ...getComponentProps('wysiwyg'),
})
const emits = defineEmits<IWysiwygEmits>()
const mergedProps = computed(() => {
  return getComponentMergedProps('wysiwyg', props) as IWysiwygProps
})

// Init
const uuid = generateUUID()
provideLocal(WYSIWYG_INJECTION_KEY, uuid)

const { meta, ctrl } = useMagicKeys()

const isCtrl = computed(() => {
  return meta?.value || ctrl?.value
})

// Store
const store = useWysiwygStore({ wysiwygProps: props }) as ReturnType<typeof useWysiwygStore>

const {
  editor,
  emits: storeEmits,
  mentionClass: mentionClassStore,
  mentionStyle: mentionStyleStore,
} = store

// Connect store emits to component emits
storeEmits.value.submit = payload => emits('submit', payload)

// Styles - container
const containerClass = computed(() => {
  return mergedProps.value?.ui?.containerClass?.({
    defaults: WYSIWYG_DEFAULT_PROPS.ui.containerClass(),
  })
})

const containerStyle = computed(() => {
  return mergedProps.value?.ui?.containerStyle?.()
})

// Styles - content
const contentClass = computed(() => {
  return mergedProps.value?.ui?.contentClass?.({
    defaults: WYSIWYG_DEFAULT_PROPS.ui.contentClass(),
  })
})

const contentStyle = computed(() => {
  return mergedProps.value?.ui?.contentStyle?.()
})

// Styles - mentions
const mentionClass = computed(() => {
  return mergedProps.value?.ui?.mentionClass?.({
    defaults: WYSIWYG_DEFAULT_PROPS.ui.mentionClass(),
  })
})

const mentionStyle = computed(() => {
  return mergedProps.value?.ui?.mentionStyle?.()
})

syncRef(mentionClass, mentionClassStore, { direction: 'ltr' })
syncRef(mentionStyle, mentionStyleStore, { direction: 'ltr' })

defineExpose({
  getEditor: () => editor.value,
  focus: (args?: { position?: 'start' | 'end' | number }) => {
    const { position = 'end' } = args ?? {}

    editor.value?.commands.focus(position)
  },
  select: () => editor.value?.commands.setTextSelection(0),
  extractMentions: () => extractMentions({ getStore: () => store }),
})
</script>

<template>
  <div
    class="wysiwyg__wrapper"
    :class="containerClass"
    :style="containerStyle"
  >
    <EditorContent
      :editor
      class="wysiwyg"
      :class="[contentClass, { 'is-ctrl': isCtrl }]"
      :style="contentStyle"
    />

    <WysiwygMentionPicker />

    <slot name="sink">
      <WysiwygSink
        v-bind="sinkProps"
      >
        <template #prepend>
          <slot name="sink-prepend" />
        </template>

        <template #append>
          <slot name="sink-append" />
        </template>
      </WysiwygSink>
    </slot>
  </div>
</template>

<style lang="scss">
@import url('../css/wysiwyg.style.scss');
</style>
