<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor, commandBtnProps } = useWysiwygStore()

function handleSetHorizontalRule() {
  editor.value?.chain().focus().setHorizontalRule().run()
}
</script>

<template>
  <div class="flex">
    <Btn
      v-bind="commandBtnProps"
      icon="i-material-symbols:horizontal-rule"
      @click.stop.prevent="handleSetHorizontalRule"
      @mousedown.stop.prevent
    />
  </div>
</template>
