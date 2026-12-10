<script setup lang="ts">
import { findParentNode } from '@tiptap/core'

import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor, commandBtnProps } = useWysiwygStore()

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
    <Btn
      icon="i-material-symbols:format-indent-decrease-rounded"
      v-bind="commandBtnProps"
      :disabled="!canOutdent"
      @click.stop.prevent="handleOutdent"
      @mousedown.stop.prevent
    />

    <Btn
      icon="i-material-symbols:format-indent-increase-rounded"
      v-bind="commandBtnProps"
      :disabled="!canIndent"
      @click.stop.prevent="handleIndent"
      @mousedown.stop.prevent
    />
  </div>
</template>
