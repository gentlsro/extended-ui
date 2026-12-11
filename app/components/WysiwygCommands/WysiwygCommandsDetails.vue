<script setup lang="ts">
import { findParentNode } from '@tiptap/core'

import { useWysiwygStore } from '../../stores/wysiwyg.store'

const { editor } = useWysiwygStore()
const { t } = useI18n()

function handleToggleDetails() {
  if (editor.value?.isActive('details')) {
    editor.value?.chain().focus().unsetDetails().run()

    return
  }

  editor.value?.chain().focus().setDetails().run()
  nameNewDetails()
}

// A new section gets a title to type over, selected, instead of an empty summary nobody notices
function nameNewDetails() {
  const _editor = editor.value

  if (!_editor) {
    return
  }

  const details = findParentNode(node => node.type.name === 'details')(_editor.state.selection)
  const summary = details?.node.firstChild

  if (!details || summary?.type.name !== 'detailsSummary' || summary.content.size) {
    return
  }

  const title = t('wysiwyg.node.details')
  const from = details.pos + 2

  _editor.chain()
    .command(({ tr }) => {
      tr.insertText(title, from)

      return true
    })
    .setTextSelection({ from, to: from + title.length })
    .run()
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
