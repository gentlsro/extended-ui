<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor, commandBtnProps } = useWysiwygStore()

function handleToggleCodeBlock() {
  editor.value?.chain().focus().toggleCodeBlock().run()
}
</script>

<template>
  <div class="flex">
    <Btn
      v-bind="commandBtnProps"
      icon="i-material-symbols:code-blocks-outline-rounded"
      :class="{ 'is-active': editor?.isActive('codeBlock') }"
      @click.stop.prevent="handleToggleCodeBlock"
      @mousedown.stop.prevent
    />
  </div>
</template>
