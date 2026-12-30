<script setup lang="ts">
import { EditorContent } from '@tiptap/vue-3'

import type { IWysiwygProps } from '../types/wysiwyg-props.type'
import type { IWysiwygEmits } from '../types/wysiwyg-emits.type'

import { extractMentions } from '../functions/extract-mentions'

import { formBeforeSubmitKey } from '#layers/ui/app/components/Form/provide/form.provide'

import { useWysiwygStore, WYSIWYG_INJECTION_KEY } from '../stores/wysiwyg.store'

import { WYSIWYG_DEFAULT_PROPS } from '../constants/wysiwyg-default-props.constant'

const props = withDefaults(defineProps<IWysiwygProps>(), {
  ...getComponentProps('wysiwyg'),
})
const emits = defineEmits<IWysiwygEmits>()
const mergedProps = computed(() => {
  return getComponentMergedProps('wysiwyg', props)
})

const uuid = generateUUID()
provideLocal(WYSIWYG_INJECTION_KEY, uuid)

const { meta, ctrl } = useMagicKeys()

const isCtrl = computed(() => {
  return meta?.value || ctrl?.value
})

const store = useWysiwygStore({ wysiwygProps: props }) as ReturnType<typeof useWysiwygStore>

const {
  editor,
  staticHtml,
  emits: storeEmits,
  mentionClass: mentionClassStore,
  mentionStyle: mentionStyleStore,
} = store

storeEmits.value.submit = payload => emits('submit', payload)
storeEmits.value.blur = () => emits('blur')

const containerClass = computed(() => {
  return mergedProps.value?.ui?.containerClass?.({
    defaults: WYSIWYG_DEFAULT_PROPS.ui.containerClass(),
  })
})

const containerStyle = computed(() => {
  return mergedProps.value?.ui?.containerStyle?.()
})

const contentClass = computed(() => {
  return mergedProps.value?.ui?.contentClass?.({
    defaults: WYSIWYG_DEFAULT_PROPS.ui.contentClass(),
  })
})

const contentStyle = computed(() => {
  return mergedProps.value?.ui?.contentStyle?.()
})

const mentionClass = computed(() => {
  return mergedProps.value?.ui?.mentionClass?.({
    defaults: WYSIWYG_DEFAULT_PROPS.ui.mentionClass(),
  })
})

const mentionStyle = computed(() => {
  return mergedProps.value?.ui?.mentionStyle?.()
})

syncRefs(mentionClass, mentionClassStore)
syncRefs(mentionStyle, mentionStyleStore)

// A Form around the editor waits for the images still uploading and shows an error when one failed
const removeSubmitCheck = inject(formBeforeSubmitKey, undefined)?.(() => {
  return store.settleUploads()?.then(result => {
    if (result !== 'uploaded') {
      return result === 'closed'
        ? $t('wysiwyg.imageUploadLost')
        : $t('wysiwyg.imageUploadFailed')
    }
  })
})
onBeforeUnmount(() => removeSubmitCheck?.())

defineExpose({
  getEditor: () => editor.value,
  /** For `WysiwygField`, which takes over the uploads of its closing drawer */
  getStore: () => store,
  /**
   * For a save outside a Form, which waits by itself: resolves with `true` once the model holds every image,
   * with `false` when an upload failed or the editor closed
   */
  waitForUploads: async () => ((await store.settleUploads()) ?? 'uploaded') === 'uploaded',
  focus: (args?: { position?: 'start' | 'end' | number }) => {
    const { position = 'end' } = args ?? {}

    editor.value?.commands.focus(position)
  },
  select: () => editor.value?.commands.setTextSelection(0),
  extractMentions: () => extractMentions({
    getStore: () => store,
  }),
})
</script>

<template>
  <div
    class="wysiwyg__wrapper"
    :class="containerClass"
    :style="containerStyle"
  >
    <!-- Above the text and under a toolbar on top, e.g. a document's title -->
    <slot name="content-prepend" />

    <EditorContent
      v-if="editor"
      :editor
      class="wysiwyg"
      :class="[contentClass, { 'is-ctrl': isCtrl }]"
      :style="contentStyle"
    />

    <!-- On the server and until the editor mounts: the content as the editor renders it, so a refresh is not empty -->
    <div
      v-else
      class="wysiwyg"
      :class="contentClass"
      :style="contentStyle"
    >
      <div
        class="tiptap ProseMirror is-static"
        :class="{ 'is-static-editable': !readonly }"
        translate="no"
        v-html="staticHtml"
      />
    </div>

    <WysiwygMentionPicker />

    <!-- The toolbar's commands are for the full editor; inline presets have no blocks to format -->
    <slot
      v-if="!preset || preset === 'full'"
      name="sink"
    >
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
