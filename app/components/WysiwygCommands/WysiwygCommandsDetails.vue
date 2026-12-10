<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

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
  <div class="flex">
    <Btn
      v-bind="commandBtnProps"
      icon="i-pajamas:details-block"
      :class="{ 'is-active': editor?.isActive('details') }"
      @click.stop.prevent="handleToggleDetails"
      @mousedown.stop.prevent
    />
  </div>
</template>
