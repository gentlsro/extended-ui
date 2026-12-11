<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

function handleToggleCodeBlock() {
  editor.value?.chain().focus().toggleCodeBlock().run()
}
</script>

<template>
  <div class="flex">
    <WysiwygCommandBtn
      icon="i-material-symbols:code-blocks-outline-rounded"
      :label="$t('wysiwyg.commands.codeBlock')"
      shortcut="mod+alt+c"
      :disabled="!editor?.can().toggleCodeBlock()"
      :active="!!(editor?.isActive('codeBlock'))"
      @click.stop.prevent="handleToggleCodeBlock"
    />
  </div>
</template>
