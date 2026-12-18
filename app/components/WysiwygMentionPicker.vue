<script setup lang="ts">
import type { VirtualElement } from '@floating-ui/dom'
import {
  autoUpdate,
  flip,
  offset,
  shift,
} from '@floating-ui/dom'

import { useFloating } from '@floating-ui/vue'
import type { CSSProperties } from 'vue'

import { useWysiwygStore } from '../stores/wysiwyg.store'

import WysiwygMentionSections from './WysiwygMentionSections.vue'

const {
  editor,
  mentionSearch,
  mentionListEl,
  mentionActive,
  mentionRect,
  mentionsConfig,
} = useWysiwygStore()

const mentionEl = ref<HTMLElement>()

const LIST_SIZE = { width: '320px', maxWidth: '320px' }
const SECTIONS_SIZE = { width: '360px', maxWidth: 'calc(100vw - 16px)' }

// (without one, the List draws each option's label itself)
const MentionItemComponent = computed(() => mentionActive.value?.render?.listItemComponent)

function handleSelection(item: IItem) {
  if (!mentionActive.value || !editor.value) {
    return
  }

  const { replace, onReplace } = mentionsConfig.value
  const { char, appendChar, type, resolveFnc, text } = mentionActive.value

  const displayText = char + (item.label ?? item.id) + (appendChar ?? '')

  // When `replace` is true, we resolve and replace the mention with plain text
  if (replace) {
    const resolvedText = resolveFnc?.({
      id: item.id,
      label: item.label ?? item.id,
      resolvedLabel: displayText,
      mention: mentionActive.value,
      type,
    }) ?? displayText

    editor.value.commands.replacePreMentionWithText(resolvedText)

    nextTick(() => {
      onReplace?.(editor.value?.view.dom.innerHTML ?? '')
    })
  } else {
    // Otherwise, insert a proper mention node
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
const OFFSET = 4
const middleware = ref([
  offset(OFFSET),
  flip({
    fallbackPlacements: ['top-start', 'bottom'],
  }),
  shift(),
])

const virtualEl = computed(() => {
  return { getBoundingClientRect: mentionRect.value! }
})

// Follows the picker's own size as its rows change, so a picker above the caret keeps its bottom edge there instead
// of growing over the line being typed
const { floatingStyles, placement, x } = useFloating(
  virtualEl,
  mentionEl,
  {
    placement: 'bottom-start',
    middleware,
    strategy: 'fixed',
    whileElementsMounted: autoUpdate,
  },
)

const { height: windowHeight } = useWindowSize()

// Above the caret, pinned by its bottom edge: rows that come and go while typing grow and shrink the picker upwards
// in the same frame, instead of a frame at the old position until it is measured again
const pickerStyle = computed((): CSSProperties => {
  const rect = mentionRect.value?.()

  if (!rect || !placement.value.startsWith('top')) {
    return floatingStyles.value
  }

  return {
    position: 'fixed',
    left: `${x.value}px`,
    bottom: `${windowHeight.value - rect.top + OFFSET}px`,
  }
})

// Typing
// While typing, rows resize and move under a resting pointer: the hover highlight (rows set it on enter, the list
// clears it on leave) waits until the pointer really moves; clicks and taps work throughout
const isTyping = ref(false)

function handleHoverWhileTyping(event: MouseEvent) {
  if (isTyping.value) {
    event.stopPropagation()
  }
}

// Each search starts from the first row, not from whatever index the previous rows had
watch(mentionSearch, () => {
  const listStore = mentionListEl.value?.store()

  if (listStore) {
    listStore.itemFocusedIdx.value = -1
  }

  isTyping.value = true
})

// A list that reloads on search shows the loaded rows only, instead of first filtering the previous ones locally and
// then swapping in the loaded ones
const searchConfig = computed(() => {
  return {
    enabled: true,
    hidden: true,
    focusFirstOnSearch: 'always' as const,
    syncWithLoad: !!mentionActive.value?.loadData?.onSearch,
    // (the typing stays in the editor: a pick must not move the focus to the hidden search)
    inputProps: { autofocus: false },
  }
})
</script>

<template>
  <!-- In `body`, so later siblings of the editor's container cannot paint over it;
       `mousedown.prevent` keeps the focus in the editor while picking. `floating-element` marks it as UI on top, so a
       drawer or dialog holding the editor does not take a click in it for one outside and close -->
  <Teleport to="body">
    <div
      v-if="mentionActive"
      ref="mentionEl"
      :style="{ ...pickerStyle, ...(mentionActive.sections ? SECTIONS_SIZE : LIST_SIZE) }"
      :data-placement="placement"
      class="mention-items floating-element"
      :class="{ 'has-sections': mentionActive.sections }"
      @mousedown.prevent
      @mousemove="isTyping = false"
      @mouseenter.capture="handleHoverWhileTyping"
      @mouseleave.capture="handleHoverWhileTyping"
    >
      <!-- One trigger for several kinds of mentions -->
      <WysiwygMentionSections v-if="mentionActive.sections" />

      <List
        v-else
        ref="mentionListEl"
        v-model:search="mentionSearch"
        :search-config
        :selection-config="{ enabled: true }"
        :load-data="mentionActive?.loadData"
        :scroller-config="{ rowHeight: 32 }"
        v-bind="mentionActive.listProps"
        @select:item="handleSelection"
      >
        <template
          v-if="MentionItemComponent"
          #item="{ row }"
        >
          <Component
            :is="MentionItemComponent"
            v-bind="row.ref"
          />
        </template>
      </List>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.mention-items {
  z-index: var(--zMax);
  display: flex;
  max-height: calc(var(--spacing) * 100);
  min-width: calc(var(--spacing) * 40);
  flex-direction: column;
  gap: calc(var(--spacing) * 2);
  overflow: auto;
  border-radius: var(--radius-custom);
  border-style: solid;
  border-width: 1px;
  border-color: light-dark(rgb(var(--color-border-rgb, 212 212 212)), rgb(var(--color-border-rgb, 82 82 82)));
  background-color: var(--color-white);
  &:where(.dark, .dark *) {
    background-color: var(--color-neutral-950);
  }

  // The list pads its rows only inline; the same inset on all four sides
  :deep(.list-content) {
    padding: var(--spacing);
  }

  // The sections lay out and scroll their own rows
  &.has-sections {
    overflow: hidden;
    padding: 0px;
  }
}
</style>
