<script setup lang="ts">
// Store
import { useWysiwygStore } from '../../stores/wysiwyg.store'

// Store
const { editor, commandBtnProps } = useWysiwygStore()

function handleToggleDetails() {
  if (editor.value?.isActive('details')) {
    editor.value?.chain().focus().unsetDetails().run()
  } else {
    editor.value?.chain().focus().setDetails().run()
  }
}
</script>

<template>
  <div flex="~">
    <!-- Set details -->
    <Btn
      v-bind="commandBtnProps"
      icon="i-pajamas:details-block"
      :class="{ 'is-active': editor?.isActive('details') }"
      @click.stop.prevent="handleToggleDetails"
      @mousedown.stop.prevent
    />
  </div>
</template>
