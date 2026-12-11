<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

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
    <WysiwygCommandBtn
      icon="i-pajamas:details-block"
      :label="$t('wysiwyg.commands.details')"
      :active="!!(editor?.isActive('details'))"
      @click.stop.prevent="handleToggleDetails"
    />
  </div>
</template>
