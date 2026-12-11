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

const { isFocused, isEditable, allowFiles, allowImages } = useWysiwygStore()

const sinkEl = useTemplateRef('sinkEl')
const hasActiveMenu = ref(false)
const toolsOpen = ref(false)

const isRendered = computed(() => isEditable.value && !!props.enabled)

const isVisible = computed(() => {
  return isRendered.value && (toolsOpen.value || hasActiveMenu.value || isFocused.value || !!props.alwaysVisible)
})

// A toolbar in the flow keeps its row while hidden, so focusing the editor does not push the content around
const isIdle = computed(() => !props.floating && !isVisible.value)

useMutationObserver(
  sinkEl,
  records => {
    hasActiveMenu.value = records.some(record => {
      const targetClasslist = (record.target as HTMLElement).classList

      return targetClasslist.contains('is-menu-active') || targetClasslist.contains('is-dialog-active')
    })
  },
  {
    subtree: true,
    attributeFilter: ['class'],
  },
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
      'is-idle': isIdle.value,
      'is-floating': props.floating,
      'placement--top': props.placement === 'top',
      'placement--bottom': props.placement === 'bottom',
    },
  ]
})
</script>

<template>
  <div
    v-if="props.floating ? isVisible : isRendered"
    ref="sinkEl"
    :aria-hidden="isIdle || undefined"
    :inert="isIdle || undefined"
    class="wysiwyg-sink group"
    role="toolbar"
    :aria-label="$t('wysiwyg.commands.toolbar')"
    :class="containerClasses"
    :style="containerStyle"
  >
    <slot name="prepend" />

    <WysiwygTools @open="toolsOpen = $event" />

    <HorizontalScroller
      class="wysiwyg-sink__content"
      :class="contentClass"
      :style="contentStyle"
      :ui="{ contentClass: () => `flex gap-0.5 items-center overflow-auto` }"
    >
      <WysiwygCommandsHistory />

      <span class="wysiwyg-sink__separator" />

      <WysiwygCommandsTextSize />

      <WysiwygCommandsTextColor />

      <WysiwygCommandsTextStyle />

      <span class="wysiwyg-sink__separator" />

      <WysiwygCommandsTextAlignment />

      <WysiwygCommandsList />

      <WysiwygCommandsIndentation />

      <span class="wysiwyg-sink__separator" />

      <div class="flex gap-px">
        <WysiwygCommandsLink />
        <WysiwygCommandsFile v-if="allowFiles" />
        <WysiwygCommandsImage v-if="allowImages" />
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
.wysiwyg-sink {
  transition:
    opacity 150ms ease,
    visibility 150ms;

  &.is-idle {
    visibility: hidden;
    opacity: 0;
  }
}

.wysiwyg-sink__content {
  &:deep(.is-active) {
    color: var(--color-secondary-ink);
    background-color: color-mix(in oklab, var(--color-secondary-ink) 12%, transparent);
  }
}

.wysiwyg-sink__separator {
  flex-shrink: 0;
  align-self: center;
  width: 1px;
  height: calc(var(--spacing) * 5);
  margin-inline: calc(var(--spacing) * 1);
  background-color: var(--color-line);
}
</style>
