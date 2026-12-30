<script setup lang="ts">
import type { Editor } from '@tiptap/vue-3'
import type { ChainedCommands } from '@tiptap/core'
import { formatShortcut } from '@ui-sdk/core'

const props = defineProps<{
  editor: Editor
  slash?: { from: number, to: number, query: string }
}>()
const emit = defineEmits<{ close: [], find: [] }>()
const { t } = useI18n()
const { isApple } = useDevice()
const input = useTemplateRef('input')
const list = useTemplateRef('list')
const query = ref('')
const selected = ref(0)
const outline = ref(false)
const id = useId()

type Item = {
  label: string
  icon: string
  hint?: string
  disabled?: boolean
  level?: number
  run: () => void
}

function format(action: (chain: ChainedCommands) => ChainedCommands) {
  return () => {
    const chain = props.editor.chain().focus()
    if (props.slash) {
      chain.deleteRange({ from: props.slash.from, to: props.slash.to })
    }
    action(chain).run()
    emit('close')
  }
}

const commands = computed<Item[]>(() => [
  ...([1, 2, 3] as const).map(level => ({
    label: `${t('wysiwyg.node.heading')} ${level}`,
    icon: ['i-lucide:heading-1', 'i-lucide:heading-2', 'i-lucide:heading-3'][level - 1]!,
    hint: '#'.repeat(level),
    run: format(chain => chain.setHeading({ level })),
  })),
  {
    label: t('wysiwyg.commands.bulletList'),
    icon: 'i-lucide:list',
    hint: '-',
    run: format(chain => chain.toggleBulletList()),
  },
  {
    label: t('wysiwyg.commands.orderedList'),
    icon: 'i-lucide:list-ordered',
    hint: '1.',
    run: format(chain => chain.toggleOrderedList()),
  },
  {
    label: t('wysiwyg.commands.taskList'),
    icon: 'i-lucide:list-checks',
    hint: '[]',
    run: format(chain => chain.toggleTaskList()),
  },
  {
    label: t('wysiwyg.tools.quote'),
    icon: 'i-lucide:text-quote',
    hint: '>',
    run: format(chain => chain.toggleBlockquote()),
  },
  {
    label: t('wysiwyg.commands.codeBlock'),
    disabled: !props.editor.can().toggleCodeBlock(),
    icon: 'i-lucide:square-code',
    hint: '```',
    run: format(chain => chain.toggleCodeBlock()),
  },
  {
    label: t('wysiwyg.commands.horizontalRule'),
    icon: 'i-lucide:minus',
    hint: '---',
    run: format(chain => chain.setHorizontalRule()),
  },
  {
    label: t('wysiwyg.paragraph'),
    icon: 'i-lucide:pilcrow',
    run: format(chain => chain.clearNodes()),
  },
])

function goToHeading(pos: number) {
  const { view } = props.editor
  const { tr } = view.state
  const target = tr.doc.resolve(pos)
  for (let depth = 1; depth <= target.depth; depth++) {
    const node = target.node(depth)
    if (node.type.name === 'details' && !node.attrs.open) {
      tr.setNodeAttribute(target.before(depth), 'open', true)
    }
  }

  // Details checks DOM visibility when the selection changes. Render the
  // expanded ancestors first so it won't redirect the caret to the summary.
  if (tr.docChanged) {
    view.dispatch(tr)
  }
  props.editor.chain().focus().setTextSelection(pos + 1).scrollIntoView().run()
  emit('close')
}

// Only scan the document when the user requests the palette, never on a slash
// keystroke or an ordinary edit.
const summary = computed(() => {
  const headings: Item[] = []
  let words = 0

  props.editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) {
      return
    }

    const text = node.textBetween(0, node.content.size, ' ', ' ')
    words += text.match(/\S+/g)?.length ?? 0

    if (node.type.name === 'heading' && text.trim()) {
      headings.push({
        label: text,
        icon: 'i-lucide:hash',
        level: node.attrs.level,
        hint: `H${node.attrs.level}`,
        run: () => goToHeading(pos),
      })
    }

    return false
  })

  return {
    headings,
    words,
    minutes: Math.ceil(words / 220),
  }
})

const textCommands = computed<Item[]>(() => [
  {
    label: t('wysiwyg.commands.bold'),
    icon: 'i-lucide:bold',
    hint: formatShortcut('mod+b', isApple),
    run: format(chain => chain.toggleBold()),
  },
  {
    label: t('wysiwyg.commands.italic'),
    icon: 'i-lucide:italic',
    hint: formatShortcut('mod+i', isApple),
    run: format(chain => chain.toggleItalic()),
  },
  {
    label: t('wysiwyg.commands.underline'),
    icon: 'i-lucide:underline',
    hint: formatShortcut('mod+u', isApple),
    run: format(chain => chain.toggleUnderline()),
  },
  {
    label: t('wysiwyg.commands.strike'),
    icon: 'i-lucide:strikethrough',
    hint: formatShortcut('mod+shift+s', isApple),
    run: format(chain => chain.toggleStrike()),
  },
  {
    label: t('wysiwyg.commands.code'),
    icon: 'i-lucide:code',
    hint: formatShortcut('mod+e', isApple),
    run: format(chain => chain.toggleCode()),
  },
  {
    label: t('wysiwyg.commands.clearFormatting'),
    icon: 'i-lucide:remove-formatting',
    run: format(chain => chain.unsetAllMarks()),
  },
])

const filterText = computed(() => (props.slash?.query ?? query.value).trim().toLocaleLowerCase())

const results = computed(() => {
  const filter = filterText.value
  const items = outline.value
    ? summary.value.headings
    : commands.value.filter(item => !item.disabled)

  if (!props.slash && !outline.value) {
    items.push(...textCommands.value, {
      label: t('wysiwyg.tools.find'),
      hint: formatShortcut('mod+f', isApple),
      icon: 'i-lucide:search',
      run: () => emit('find'),
    })
    if (filter) {
      items.push(...summary.value.headings)
    }
  }

  return items.filter(item => item.label.toLocaleLowerCase().includes(filter)
    || item.hint?.toLowerCase() === filter
    || (item.hint?.startsWith('#') && filter === `h${item.hint.length}`))
})

// The commands are rebuilt whenever the editor's reactive state catches up, two frames after a keystroke. Watch the
// rows themselves, so an arrow key pressed in between keeps its row
watch([
  filterText,
  outline,
  () => results.value.map(item => item.label).join('\n'),
], () => {
  selected.value = 0
  list.value?.scrollTo(0, 0)
})

function handleKey(event: KeyboardEvent) {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) {
    return
  }

  const size = results.value.length
  if (event.key === 'Escape') {
    emit('close')
  } else if (event.key === 'Enter' && !event.shiftKey) {
    // Consume Enter even with no matches. A comment editor would submit it.
    results.value[selected.value]?.run()
  } else if (size && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
    const delta = event.key === 'ArrowDown'
      ? 1
      : -1
    selected.value = (selected.value + size + delta) % size
    list.value?.children[selected.value]?.scrollIntoView({ block: 'nearest' })
  } else {
    return
  }

  event.preventDefault()
  event.stopPropagation()
}

function switchTab(value: boolean) {
  outline.value = value
  query.value = ''
  input.value?.focus()
}

onMounted(() => input.value?.focus())
defineExpose({ handleKey })
</script>

<template>
  <div
    class="wysiwyg-palette"
    @mousedown.prevent
  >
    <template v-if="!slash">
      <div class="flex items-center px-2 pt-2 gap-1">
        <button
          v-for="tab in [false, true]"
          :key="String(tab)"
          type="button"
          :aria-pressed="outline === tab"
          class="palette-tab"
          @click="switchTab(tab)"
        >
          {{ tab ? $t('wysiwyg.tools.outline') : $t('wysiwyg.tools.commands') }}
        </button>
        <WysiwygCommandBtn
          class="ml-auto"
          icon="i-lucide:x"
          :label="$t('wysiwyg.tools.close')"
          @click="emit('close')"
        />
      </div>
      <label class="flex items-center gap-2 p-3 border-b border-line">
        <span class="i-lucide:search size-4 text-muted" />
        <input
          ref="input"
          v-model="query"
          role="combobox"
          aria-expanded="true"
          autocomplete="off"
          :aria-label="$t('wysiwyg.tools.filter')"
          :placeholder="$t('wysiwyg.tools.filter')"
          :aria-controls="id"
          :aria-activedescendant="results.length ? `${id}-${selected}` : undefined"
          class="flex-1 min-w-0 outline-none text-sm bg-transparent"
          @mousedown.stop
          @keydown.stop="handleKey"
        >
      </label>
    </template>
    <div
      v-else
      class="flex items-center justify-between px-3 pt-2.5 pb-1 text-xs text-muted font-medium"
    >
      {{ $t('wysiwyg.tools.insert') }}
      <span
        class="sr-only"
        role="status"
      >{{ results[selected]?.label }}</span>
      <kbd>Esc</kbd>
    </div>

    <div
      :id
      ref="list"
      class="palette-list"
      role="listbox"
      :aria-label="outline ? $t('wysiwyg.tools.outline') : $t('wysiwyg.tools.commands')"
    >
      <button
        v-for="(item, idx) in results"
        :id="`${id}-${idx}`"
        :key="idx"
        type="button"
        role="option"
        tabindex="-1"
        :aria-selected="idx === selected"
        class="palette-option"
        :style="{ paddingLeft: item.level ? `${(item.level - 1) * 10 + 8}px` : undefined }"
        @mousemove="selected = idx"
        @click="item.run"
      >
        <span class="palette-icon"><span :class="item.icon" /></span>
        <span class="truncate">{{ item.label }}</span>
        <kbd v-if="item.hint">{{ item.hint }}</kbd>
      </button>
      <div
        v-if="!results.length"
        role="status"
        class="text-sm text-muted text-center p-4"
      >
        {{ outline && !summary.headings.length ? $t('wysiwyg.tools.noHeadings') : $t('wysiwyg.tools.empty') }}
      </div>
    </div>
    <div
      v-if="!slash"
      class="flex items-center justify-between gap-2 border-t border-line text-xs text-muted px-3 py-2.5"
    >
      <span>{{ $t('wysiwyg.tools.words', summary.words) }}</span>
      <span class="flex items-center gap-1">
        <span class="i-lucide:clock-3" />
        {{ $t('wysiwyg.tools.reading', { count: summary.minutes }) }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.wysiwyg-palette {
  width: min(304px, 100vw - 20px);
}

.palette-tab {
  font-size: 13px;
  padding: 5px 10px;
  font-weight: 500;
  cursor: pointer;
  border-radius: var(--radius-md);
}

.palette-tab[aria-pressed='true'],
.palette-option[aria-selected='true'] {
  background: color-mix(in oklab, var(--color-secondary-ink) 10%, transparent);
  color: var(--color-secondary-ink);
}

.palette-list {
  padding: 5px;
  max-height: min(314px, 40dvh);
  overflow: auto;
  overscroll-behavior: contain;
}

.palette-option {
  display: flex;
  width: 100%;
  gap: 10px;
  align-items: center;
  font-size: 14px;
  line-height: 1.4;
  cursor: pointer;
  text-align: left;
  padding: 5px 8px;
  border-radius: var(--radius-custom);
}

.palette-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: none;
  background: var(--color-surface);
  border: 1px solid var(--color-line);
  border-radius: var(--radius-md);
  font-size: 16px;
}

kbd {
  margin-left: auto;
  font:
    12px ui-monospace,
    monospace;
  color: var(--color-muted);
}
</style>
