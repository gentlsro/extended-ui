<script setup lang="ts">
import type { VirtualElement } from '@floating-ui/dom'
import {
  flip,
  offset,
  shift,
} from '@floating-ui/dom'

import { useFloating } from '@floating-ui/vue'

// Store
import { useWysiwygStore } from '../stores/wysiwyg.store'

// Store
const {
  editor,
  mentionSearch,
  mentionListEl,
  mentionActive,
  mentionRect,
  mentionsConfig,
} = useWysiwygStore()

// Layout
const mentionEl = ref<HTMLElement>()

const MentionItemComponent = computed(() => {
  const { listItemComponent } = mentionActive.value?.render ?? {}

  return listItemComponent ?? 'div'
})

function handleSelection(item: IItem) {
  if (!mentionActive.value || !editor.value) {
    return
  }

  const { replace, onReplace } = mentionsConfig.value
  const { char, appendChar, type, resolveFnc, text } = mentionActive.value

  const displayText = char + (item.label ?? item.id) + (appendChar ?? '')

  // When `replace` is true, we resolve and replace the mention with plain text
  if (replace) {
    const resolvedText = resolveFnc?.(item.id) ?? displayText

    editor.value.commands.replacePreMentionWithText(resolvedText)

    nextTick(() => {
      onReplace?.(editor.value?.view.dom.innerHTML ?? '')
    })
  }

  // Otherwise, insert a proper mention node
  else {
    editor.value.commands.insertMention({
      id: item.id,
      label: item.label ?? item.id,
      mentionType: type,
      displayText,
      source: text?.serialize({ id: item.id, label: item.label ?? item.id }),
    })
  }
}

// Floating UI
// Opens above the caret when there is no room below (e.g. an editor at the bottom of the window)
const middleware = ref([offset(4), flip({ fallbackPlacements: ['top-start', 'bottom'] }), shift()])

const virtualEl = computed(() => {
  return { getBoundingClientRect: mentionRect.value! }
})

const { floatingStyles, placement } = useFloating(
  virtualEl,
  mentionEl,
  { placement: 'bottom-start', middleware, strategy: 'fixed' },
)
</script>

<template>
  <!-- In `body`, so later siblings of the editor's container cannot paint over it;
       `mousedown.prevent` keeps the focus in the editor while picking -->
  <Teleport to="body">
    <div
      v-if="mentionActive"
      ref="mentionEl"
      :style="{ ...floatingStyles, width: '320px', maxWidth: '320px' }"
      :placement
      class="mention-items"
      @mousedown.prevent
    >
      <List
        ref="mentionListEl"
        v-model:search="mentionSearch"
        no-autofocus
        :search-config="{ enabled: true, hidden: true, focusFirstOnSearch: 'always' }"
        :selection-config="{ enabled: true }"
        :load-data="mentionActive?.loadData"
        :scroller-config="{ rowHeight: 32 }"
        v-bind="mentionActive.listProps"
        @select:item="handleSelection"
      >
        <template
          v-if="MentionItemComponent"
          #option="{ item }"
        >
          <Component
            :is="MentionItemComponent"
            v-bind="item"
          />
        </template>
      </List>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.mention-items {
  @apply flex gap-2 p-b-1 flex-col rounded-custom z-$zMax max-h-100
    overflow-auto border-1 border-ca min-w-40 bg-white dark:bg-dark-950;
}
</style>
