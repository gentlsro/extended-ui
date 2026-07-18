<script setup lang="ts">
// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

function handleSetHorizontalRule() {
  editor.value?.chain().focus().setHorizontalRule().run()
}
</script>

<template>
  <div flex="~">
    <!-- Horizontal rule / Divider -->
    <Btn
      v-bind="commandBtnProps"
      icon="i-material-symbols:horizontal-rule"
      @click.stop.prevent="handleSetHorizontalRule"
      @mousedown.stop.prevent
    />
  </div>
</template>
