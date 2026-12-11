<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3'
import { closeHistory } from '@tiptap/pm/history'
import { documentSearchKey, replaceMatch } from '../extensions/document-search'

const props = defineProps<{ editor: Editor }>()
const emit = defineEmits<{ close: [], replace: [] }>()

const input = useTemplateRef('input')
const { from, to } = props.editor.state.selection
const query = ref(props.editor.state.doc.textBetween(from, to, '\n').split('\n')[0] ?? '')
const replacement = ref('')
const matchCase = ref(false)
const showReplace = ref(false)
const result = shallowRef(documentSearchKey.getState(props.editor.state))
const count = computed(() => result.value?.matches.length ?? 0)

function refresh() {
  result.value = documentSearchKey.getState(props.editor.state)
}

function search(active?: number) {
  const { view } = props.editor
  const action = isNil(active)
    ? { query: query.value, matchCase: matchCase.value }
    : { active }

  view.dispatch(view.state.tr.setMeta(documentSearchKey, action).setMeta('addToHistory', false))
  const current = view.dom.querySelector('.wysiwyg-match.is-current')
  current?.scrollIntoView({ block: 'center', inline: 'nearest' })
}

function step(delta: number) {
  search((result.value?.active ?? 0) + delta)
}

function handleKey(event: KeyboardEvent) {
  // Enter confirms an IME candidate before v-model receives the final text.
  if (event.isComposing || event.keyCode === 229) {
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
    event.preventDefault()
    if (event.target === input.value) {
      step(event.shiftKey
        ? -1
        : 1)
    } else {
      replace(false)
    }
  }
}

function replace(all: boolean) {
  const { editor } = props
  const { state, view } = editor
  const data = documentSearchKey.getState(state)

  if (!editor.isEditable || !data?.matches.length) {
    return
  }

  // Work backwards to keep every original position valid. One undo restores
  // the entire batch, independently of whatever was typed before it.
  const tr = closeHistory(state.tr)
  let end = 0
  const targets = all
    ? data.matches.filter(match => {
        // Replace shared characters only once, taking the leftmost match.
        if (match.from < end) {
          return false
        }
        end = match.to

        return true
      })
    : data.matches.slice(data.active, data.active + 1)

  for (const match of targets.toReversed()) {
    replaceMatch(tr, match, replacement.value)
  }

  if (tr.docChanged) {
    view.dispatch(tr)
    // Keep the first keystroke after closing Find out of this history group.
    view.dispatch(closeHistory(view.state.tr))
    // Focus is in the find panel, so a save-on-blur editor may not blur again.
    emit('replace')
  }
  if (!all && result.value?.matches.length) {
    const next = result.value.matches.findIndex(m => m.from >= tr.mapping.map(targets[0]!.to))
    search(Math.max(0, next))
  }
}

onMounted(() => {
  props.editor.on('transaction', refresh)
  search()
  input.value?.select()
})

watch([query, matchCase], () => search())

onBeforeUnmount(() => {
  props.editor.off('transaction', refresh)
  if (!props.editor.isDestroyed) {
    const { view } = props.editor
    view.dispatch(view.state.tr.setMeta(documentSearchKey, { query: '', matchCase: false }))
  }
})
</script>

<template>
  <div
    class="wysiwyg-find"
    role="search"
    :aria-label="$t('wysiwyg.tools.find')"
    @keydown.stop="handleKey"
  >
    <div class="flex items-center gap-1">
      <WysiwygCommandBtn
        :label="$t('wysiwyg.tools.replace')"
        :icon="showReplace ? 'i-lucide:chevron-down' : 'i-lucide:chevron-right'"
        :aria-expanded="showReplace"
        @click="showReplace = !showReplace"
      />
      <div class="find-field">
        <input
          ref="input"
          v-model="query"
          :aria-label="$t('wysiwyg.tools.find')"
          :placeholder="$t('wysiwyg.tools.find')"
        >
        <span
          v-if="query"
          role="status"
          class="text-xs tabular-nums text-muted whitespace-nowrap"
        >{{ count ? (result?.active ?? 0) + 1 : 0 }} / {{ count }}</span>
        <WysiwygCommandBtn
          icon="i-lucide:case-sensitive"
          :label="$t('wysiwyg.tools.matchCase')"
          :active="matchCase"
          @click="matchCase = !matchCase"
        />
      </div>
      <WysiwygCommandBtn
        icon="i-lucide:arrow-up"
        :label="$t('wysiwyg.tools.previous')"
        :disabled="!count"
        @click="step(-1)"
      />
      <WysiwygCommandBtn
        icon="i-lucide:arrow-down"
        :label="$t('wysiwyg.tools.next')"
        :disabled="!count"
        @click="step(1)"
      />
      <WysiwygCommandBtn
        icon="i-lucide:x"
        :label="$t('wysiwyg.tools.close')"
        @click="emit('close')"
      />
    </div>
    <div
      v-if="showReplace"
      class="mt-1.5 flex items-center gap-1"
    >
      <div class="find-field">
        <input
          v-model="replacement"
          :aria-label="$t('wysiwyg.tools.replaceWith')"
          :placeholder="$t('wysiwyg.tools.replaceWith')"
        >
      </div>
      <Btn
        size="sm"
        no-uppercase
        :label="$t('wysiwyg.tools.replace')"
        :disabled="!count"
        @mousedown.prevent
        @click="replace(false)"
      />
      <Btn
        size="sm"
        no-uppercase
        :label="$t('wysiwyg.tools.replaceAll')"
        :disabled="!count"
        @mousedown.prevent
        @click="replace(true)"
      />
    </div>
  </div>
</template>

<style scoped>
.wysiwyg-find {
  width: min(394px, 100vw - 20px);
  padding: 8px;
}

.find-field {
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
  gap: 4px;
  padding: 3px 4px 3px 9px;
  border: 1px solid var(--color-line);
  border-radius: 7px;
  background: var(--color-surface-muted);
}

.find-field:focus-within {
  border-color: var(--color-secondary-ink);
}

input {
  min-width: 0;
  flex: 1;
  outline: none;
  background: transparent;
  height: 26px;
  font-size: 14px;
}

:global(.wysiwyg .wysiwyg-match) {
  background: #fbbf2466;
  border-radius: 2px;
}

:global(.wysiwyg .wysiwyg-match.is-current) {
  background: #ffa633;
  color: #201308;
}

/* Reveal only the active match's ancestors. The saved open state survives
   stepping to another match, closing Find, and undoing a replacement. */
:global(.wysiwyg [data-type='detailsContent'][hidden]:has(.wysiwyg-match.is-current)) {
  display: block !important;
}
</style>
