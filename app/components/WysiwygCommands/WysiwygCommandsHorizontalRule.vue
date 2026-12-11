<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

function handleSetHorizontalRule() {
  editor.value?.chain().focus().setHorizontalRule().run()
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
