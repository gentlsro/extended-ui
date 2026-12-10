<script setup lang="ts">
import type { IWysiwygSinkProps } from '../types/wysiwyg-sink-props.type'

import { WYSIWYG_SINK_DEFAULT_PROPS } from '../constants/wysiwyg-sink-default-props.constant'

import { useWysiwygStore } from '../stores/wysiwyg.store'

const props = withDefaults(defineProps<IWysiwygSinkProps>(), {
  ...getComponentProps('wysiwygSink'),
})

const mergedProps = computed(() => {
  return getComponentMergedProps('wysiwygSink', props) as IWysiwygSinkProps
})

const { isFocused, isEditable } = useWysiwygStore()

const sinkEl = useTemplateRef('sinkEl')
const hasActiveMenu = ref(false)

const isVisible = computed(() => {
  if (!isEditable.value) {
    return false
  }

  if (!props.enabled) {
    return false
  }

  return hasActiveMenu.value || isFocused.value || props.alwaysVisible
})

useMutationObserver(
  sinkEl,
  records => {
    hasActiveMenu.value = records.some(record => {
      const targetClasslist = (record.target as HTMLElement).classList

      return targetClasslist.contains('is-menu-active') || targetClasslist.contains('is-dialog-active')
    })
  },
  { subtree: true, attributeFilter: ['class'] },
)

const containerClass = computed(() => {
  return mergedProps.value?.ui?.containerClass?.({
    defaults: WYSIWYG_SINK_DEFAULT_PROPS.ui.containerClass({
      placement: props.placement ?? 'bottom',
      floating: props.floating ?? false,
    }),
  })
})

const containerStyle = computed(() => {
  return mergedProps.value?.ui?.containerStyle?.()
})

const contentClass = computed(() => {
  return mergedProps.value?.ui?.contentClass?.({
    defaults: WYSIWYG_SINK_DEFAULT_PROPS.ui.contentClass(),
  })
})

const contentStyle = computed(() => {
  return mergedProps.value?.ui?.contentStyle?.()
})

const containerClasses = computed(() => {
  return [
    containerClass.value,
    {
      'is-floating': props.floating,
      'placement--top': props.placement === 'top',
      'placement--bottom': props.placement === 'bottom',
    },
  ]
})
</script>

<template>
  <div
    v-if="isVisible"
    ref="sinkEl"
    class="wysiwyg-sink group"
    :class="containerClasses"
    :style="containerStyle"
  >
    <slot name="prepend" />

    <HorizontalScroller
      class="wysiwyg-sink__content"
      :class="contentClass"
      :style="contentStyle"
      :ui="{ contentClass: () => `flex gap-1 items-center overflow-auto` }"
    >
      <WysiwygCommandsTextSize />

      <WysiwygCommandsTextColor />

      <WysiwygCommandsTextStyle />

      <WysiwygCommandsTextAlignment />

      <WysiwygCommandsList />

      <WysiwygCommandsIndentation />

      <div class="flex gap-px">
        <WysiwygCommandsLink />
        <WysiwygCommandsFile />
        <WysiwygCommandsImage />
      </div>

      <div class="flex gap-px">
        <WysiwygCommandsDetails />
        <WysiwygCommandsCodeBlock />
        <WysiwygCommandsHorizontalRule />
      </div>
    </HorizontalScroller>
    <slot name="append" />
  </div>
</template>

<style lang="scss" scoped>
.wysiwyg-sink__content {
  &:deep(.is-active) {
    color: rgb(var(--color-secondary-rgb, 182 0 107));
    &:where(.dark, .dark *) {
      color: rgb(var(--color-secondary-rgb, 182 0 107));
    }
  }
}
</style>
