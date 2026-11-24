<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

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
  <Btn
    v-bind="commandBtnProps"
    icon="i-material-symbols:format-color-text-rounded"
    :style="{ color: currentTextColor }"
    @click.stop.prevent
    @mousedown.stop.prevent
  >
    <MenuProxy>
      <ColorPicker
        @update:model-value="handleSetColor"
        @click.stop.prevent
        @mousedown.stop.prevent
      />
    </MenuProxy>
  </Btn>
</template>
