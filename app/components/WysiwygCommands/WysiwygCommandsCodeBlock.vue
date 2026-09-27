<script setup lang="ts">
// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

function handleToggleCodeBlock() {
  editor.value?.chain().focus().toggleCodeBlock().run()
}
</script>

<template>
  <div flex="~">
    <!-- Code block -->
    <Btn
      v-bind="commandBtnProps"
      icon="i-material-symbols:code-blocks-outline-rounded"
      :class="{ 'is-active': editor?.isActive('codeBlock') }"
      @click.stop.prevent="handleToggleCodeBlock"
      @mousedown.stop.prevent
    />
  </div>
</template>
