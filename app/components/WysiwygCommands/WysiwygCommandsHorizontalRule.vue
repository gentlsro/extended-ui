<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

// After the current block: a divider never replaces selected text
function handleSetHorizontalRule() {
  const $to = editor.value?.state.selection.$to

  if (!$to) {
    return
  }

  editor.value?.chain().focus().setTextSelection($to.end()).setHorizontalRule().run()
}
</script>

<template>
  <div class="flex">
    <WysiwygCommandBtn
      icon="i-material-symbols:horizontal-rule"
      :label="$t('wysiwyg.commands.horizontalRule')"
      @click.stop.prevent="handleSetHorizontalRule"
    />
  </div>
</template>
