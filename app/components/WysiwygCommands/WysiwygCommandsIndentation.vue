<script setup lang="ts">
import { findParentNode } from '@tiptap/core'

import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()

const listItemName = computed(() => {
  const selection = editor.value?.state.selection

  if (!selection) {
    return undefined
  }

  return findParentNode(node => ['taskItem', 'listItem'].includes(node.type.name))(selection)?.node.type.name
})

const canIndent = computed(() => {
  if (!listItemName.value) {
    return false
  }

  return !!editor.value?.can().sinkListItem(listItemName.value)
})

const canOutdent = computed(() => {
  if (!listItemName.value) {
    return false
  }

  return !!editor.value?.can().liftListItem(listItemName.value)
})

function handleIndent() {
  if (listItemName.value === 'taskItem') {
    editor.value?.chain().focus().sinkTaskItem().run()
  } else if (listItemName.value) {
    editor.value?.chain().focus().sinkListItem(listItemName.value).run()
  }
}

function handleOutdent() {
  if (listItemName.value) {
    editor.value?.chain().focus().liftListItem(listItemName.value).run()
  }
}
</script>

<template>
  <div class="flex gap-px">
    <WysiwygCommandBtn
      icon="i-material-symbols:format-indent-decrease-rounded"
      :label="$t('wysiwyg.commands.outdent')"
      shortcut="shift+Tab"
      :disabled="!canOutdent"
      @click.stop.prevent="handleOutdent"
    />

    <WysiwygCommandBtn
      icon="i-material-symbols:format-indent-increase-rounded"
      :label="$t('wysiwyg.commands.indent')"
      shortcut="Tab"
      :disabled="!canIndent"
      @click.stop.prevent="handleIndent"
    />
  </div>
</template>
