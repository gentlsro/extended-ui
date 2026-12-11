<script setup lang="ts">
import { ariaKeyshortcuts, formatShortcut } from '@ui-sdk/core'

import { useWysiwygStore } from '../stores/wysiwyg.store'

/**
 * An icon button of the toolbar: named by its tooltip, which also shows the keyboard shortcut
 */
type IProps = {
  /** The command's name, for the tooltip and screen readers */
  label: string
  /** A ui-sdk shortcut string, such as `mod+b` */
  shortcut?: string
  /** Whether the command is on where the caret is */
  active?: boolean
}

defineOptions({ inheritAttrs: false })

const props = defineProps<IProps>()

const { commandBtnProps } = useWysiwygStore()
const { isApple } = useDevice()

const shortcutLabel = computed(() => props.shortcut
  ? formatShortcut(props.shortcut, isApple)
  : undefined)
const ariaShortcut = computed(() => props.shortcut
  ? ariaKeyshortcuts(props.shortcut, isApple)
  : undefined)
</script>

<template>
  <Btn
    v-bind="{ ...commandBtnProps, ...$attrs }"
    :class="{ 'is-active': active }"
    :aria-pressed="active === undefined ? undefined : active"
    :aria-keyshortcuts="ariaShortcut"
    :tooltip="{ label, props: { placement: 'top', delay: [400, 0] } }"
    @mousedown.stop.prevent
  >
    <template #tooltip>
      <span class="wysiwyg-command-btn__tooltip">
        {{ label }}

        <span
          v-if="shortcutLabel"
          class="wysiwyg-command-btn__shortcut"
        >
          {{ shortcutLabel }}
        </span>
      </span>
    </template>

    <slot />
  </Btn>
</template>

<style scoped>
.wysiwyg-command-btn__tooltip {
  display: inline-flex;
  align-items: baseline;
  gap: calc(var(--spacing) * 2);
  white-space: nowrap;
}

.wysiwyg-command-btn__shortcut {
  opacity: 0.6;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
}
</style>
