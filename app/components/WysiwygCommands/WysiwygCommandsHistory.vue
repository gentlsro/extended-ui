<script setup lang="ts">
import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

const canUndo = computed(() => !!editor.value?.can().undo())
const canRedo = computed(() => !!editor.value?.can().redo())

function handleUndo() {
  editor.value?.chain().focus().undo().run()
}

function handleRedo() {
  editor.value?.chain().focus().redo().run()
}
</script>

<template>
  <div class="flex gap-px">
    <WysiwygCommandBtn
      icon="i-lucide:undo-2"
      :label="$t('wysiwyg.commands.undo')"
      shortcut="mod+z"
      :disabled="!canUndo"
      @click.stop.prevent="handleUndo"
    />

    <WysiwygCommandBtn
      icon="i-lucide:redo-2"
      :label="$t('wysiwyg.commands.redo')"
      shortcut="mod+shift+z"
      :disabled="!canRedo"
      @click.stop.prevent="handleRedo"
    />
  </div>
</template>
