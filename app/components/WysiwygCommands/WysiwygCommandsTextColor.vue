<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

defineOptions({ inheritAttrs: false })

const { editor, commandBtnProps } = useWysiwygStore()
const currentTextColor = computed(() => {
  return editor.value?.getAttributes('textStyle')?.color
})

function handleSetColor(color?: string | null) {
  if (color) {
    editor.value?.chain().focus().setColor(color).run()
  } else {
    editor.value?.chain().focus().unsetColor().run()
  }
}
</script>

<template>
  <MenuProxy>
    <template #trigger="{ props: triggerProps }">
      <Btn
        v-bind="{ ...commandBtnProps, ...$attrs, ...triggerProps }"
        icon="i-material-symbols:format-color-text-rounded"
        :style="{ color: currentTextColor }"
        @click.stop.prevent
        @mousedown.stop.prevent
      />
    </template>

    <ColorPicker
      @update:model-value="handleSetColor"
      @click.stop.prevent
      @mousedown.stop.prevent
    />
  </MenuProxy>
</template>
