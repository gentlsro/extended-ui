<script setup lang="ts">
import { autoUpdate, flip, offset, shift } from '@floating-ui/dom'
import { useFloating } from '@floating-ui/vue'
import { TextSelection } from '@tiptap/pm/state'
import type { Transaction } from '@tiptap/pm/state'
import { useWysiwygStore } from '../stores/wysiwyg.store'
import WysiwygPalette from './WysiwygPalette.vue'
import WysiwygFind from './WysiwygFind.vue'

type Mode = 'slash' | 'commands' | 'find' | 'selection'
const emit = defineEmits<{ open: [value: boolean] }>()
const { editor, isFocused, mentionActive, mentionByChar, commit, emitOnBlur } = useWysiwygStore()
const trigger = useTemplateRef('trigger')
const panel = useTemplateRef('panel')
const palette = useTemplateRef('palette')
const mode = ref<Mode>()
const slash = shallowRef<{ from: number, to: number, query: string }>()
const anchor = shallowRef<{ contextElement: HTMLElement, getBoundingClientRect: () => DOMRect }>()
const { floatingStyles } = useFloating(anchor, panel, {
  placement: computed(() => mode.value === 'selection'
    ? 'top'
    : 'bottom-start'),
  strategy: 'fixed',
  middleware: computed(() => [
    offset(7),
    flip(),
    // A long document can put the toolbar outside the viewport.
    shift({ padding: 10, crossAxis: mode.value === 'commands' || mode.value === 'find' }),
  ]),
  whileElementsMounted: autoUpdate,
})

function close(focus = true) {
  mode.value = undefined
  slash.value = undefined
  if (focus) {
    editor.value?.commands.focus()
  }
}

function open(tool: 'commands' | 'find') {
  const button = trigger.value
  if (!button || !editor.value) {
    return
  }

  if (mode.value === tool) {
    close()

    return
  }

  slash.value = undefined
  anchor.value = {
    contextElement: button,
    getBoundingClientRect: () => button.getBoundingClientRect(),
  }
  mode.value = tool
}

function syncSelection({ transaction }: { transaction: Transaction }) {
  const current = editor.value
  if (!current || current.isDestroyed || mode.value === 'find' || mode.value === 'commands') {
    return
  }

  const { selection } = current.state
  const { from, to, $from, empty } = selection
  const { view } = current
  if (!current.isFocused || !current.isEditable || mentionActive.value || view.composing
    || !(selection instanceof TextSelection) || $from.parent.type.spec.code) {
    close(false)

    return
  }

  if (empty) {
    const block = $from.parent
    // Only a newly inserted slash starts a command. Returning the caret to
    // existing text (including a dismissed command) must leave it literal.
    const starting = transaction.docChanged && block.content.size === 1 && block.firstChild?.text === '/'
      && transaction.mapping.invert().mapResult(from - 1, 1).deleted
    if ((!starting && slash.value?.from !== $from.start()) || mentionByChar.value['/'] || block.type.name !== 'paragraph'
      || block.childCount !== 1 || !block.firstChild?.isText || block.firstChild.marks.length
      || block.content.size !== $from.parentOffset || block.content.size > 48
      || !/^\/[\p{L}\p{N} -]*$/u.test(block.textContent)) {
      close(false)

      return
    }

    slash.value = {
      from: $from.start(),
      to,
      query: block.textContent.slice(1),
    }
    mode.value = 'slash'
  } else {
    slash.value = undefined
    mode.value = 'selection'
  }

  anchor.value = {
    contextElement: view.dom,
    getBoundingClientRect() {
      if (view.isDestroyed || to > view.state.doc.content.size) {
        return new DOMRect()
      }

      const start = view.coordsAtPos(from)
      const end = view.coordsAtPos(to, -1)
      const width = Math.abs(start.top - end.top) < 4
        ? Math.max(0, end.right - start.left)
        : 0

      return new DOMRect(start.left, start.top, width, start.bottom - start.top)
    },
  }
}

function handleKey(event: KeyboardEvent) {
  if (event.isComposing || mentionActive.value) {
    return
  }

  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
    && (event.key === '/' || event.key.toLowerCase() === 'f')) {
    event.stopPropagation()
    event.preventDefault()
    open(event.key === '/'
      ? 'commands'
      : 'find')
  } else if (mode.value && event.key === 'Escape') {
    event.stopPropagation()
    event.preventDefault()
    close()
  } else if (mode.value === 'slash') {
    palette.value?.handleKey(event)
  }
}

watch(editor, (current, _, cleanup) => {
  if (!current) {
    return
  }

  const dom = current.view.dom
  dom.addEventListener('keydown', handleKey, true)
  current.on('selectionUpdate', syncSelection)
  current.on('update', syncSelection)
  cleanup(() => {
    dom.removeEventListener('keydown', handleKey, true)
    current.off('selectionUpdate', syncSelection)
    current.off('update', syncSelection)
  })
}, { immediate: true })

watch(mode, value => emit('open', !!value), { flush: 'sync' })
watch(isFocused, focused => {
  if (!focused && (mode.value === 'selection' || mode.value === 'slash')) {
    close(false)
  }
})

onClickOutside(panel, () => close(false), {
  ignore: [trigger],
})
</script>

<template>
  <div
    ref="trigger"
    class="flex gap-px shrink-0 rounded-lg bg-surface-muted"
  >
    <WysiwygCommandBtn
      icon="i-lucide:square-slash"
      :label="$t('wysiwyg.tools.commands')"
      shortcut="mod+/"
      :active="mode === 'commands' || mode === 'slash'"
      @click="open('commands')"
    />
    <WysiwygCommandBtn
      icon="i-lucide:search"
      :label="$t('wysiwyg.tools.find')"
      shortcut="mod+f"
      :active="mode === 'find'"
      @click="open('find')"
    />
  </div>

  <Teleport to="body">
    <div
      v-if="mode && editor"
      ref="panel"
      class="wysiwyg-tools floating-element bg-surface text-ink border border-line"
      :style="floatingStyles"
      @keydown.esc.stop.prevent="close()"
    >
      <WysiwygFind
        v-if="mode === 'find'"
        :editor
        @replace="emitOnBlur && commit()"
        @close="close()"
      />
      <div
        v-else-if="mode === 'selection'"
        role="toolbar"
        :aria-label="$t('wysiwyg.tools.selection')"
        class="flex items-center p-1 gap-1"
      >
        <WysiwygCommandsTextStyle />
        <span class="border-l border-line h-5" />
        <WysiwygCommandBtn
          icon="i-lucide:text-quote"
          :label="$t('wysiwyg.tools.quote')"
          :active="editor.isActive('blockquote')"
          @click="editor.chain().focus().toggleBlockquote().run()"
        />
        <WysiwygCommandBtn
          icon="i-lucide:search"
          :label="$t('wysiwyg.tools.find')"
          @click="open('find')"
        />
      </div>
      <WysiwygPalette
        v-else
        :key="mode"
        ref="palette"
        :editor
        :slash
        @close="close()"
        @find="open('find')"
      />
    </div>
  </Teleport>
</template>

<style scoped>
.wysiwyg-tools {
  z-index: var(--zMax);
  border-radius: 12px;
  box-shadow:
    0 3px 8px rgb(0 0 0 / 6%),
    0 12px 36px rgb(0 0 0 / 14%);
  max-width: calc(100vw - 20px);
}

.wysiwyg-tools :deep(.is-active) {
  color: var(--color-secondary-ink);
  background: color-mix(in oklab, var(--color-secondary-ink) 12%, transparent);
}
</style>
