import { InputRule, renderNestedMarkdownContent } from '@tiptap/core'
import { TaskItem } from '@tiptap/extension-list'
import type { TaskItemOptions } from '@tiptap/extension-list'

declare module '@tiptap/core' {
  // eslint-disable-next-line ts/consistent-type-definitions -- Tiptap requires interface for module augmentation
  interface Commands<ReturnType> {
    taskItemSink: {
      /**
       * Nests the task item into the previous one, a new subtask list inherits the numbering of its parent list
       */
      sinkTaskItem: () => ReturnType
    }
  }
}

/**
 * Matches `[] `, `[ ] `, `[x] ` or `[X] ` typed at the start of a list item
 */
const TASK_IN_LIST_REGEX = /^\s*\[([ x]?)\]\s$/i

/**
 * Task item that
 * - can be reordered by dragging (see `list()`)
 * - is also created by the GitLab-like `- [] Task` and `1. [] Task` syntaxes
 *   (`- ` / `1. ` already create a list before the brackets are typed)
 * - nests with `Tab`; a new subtask list inherits the numbering of its parent list (`1.1`)
 */
export function taskItem(options?: Partial<TaskItemOptions>) {
  return TaskItem.extend({
    draggable: true,

    renderMarkdown: (node, h, ctx) => {
      const marker = ctx?.meta?.parentAttrs?.numeric ? `${(ctx.index ?? 0) + 1}. ` : '- '

      return renderNestedMarkdownContent(node, h, `${marker}[${node.attrs?.checked ? 'x' : ' '}] `)
    },

    addCommands() {
      return {
        ...this.parent?.(),

        sinkTaskItem: () => ({ tr, commands, dispatch }) => {
          const isSunk = commands.sinkListItem(this.name)

          // Nothing was applied in a dry run (`can()`)
          if (!isSunk || !dispatch) {
            return isSunk
          }

          const { $from } = tr.selection
          const list = $from.node(-2)
          const parentList = $from.node(-4)

          // A subtask list just created by sinking follows its parent list's numbering
          if (list.childCount === 1) {
            tr.setNodeAttribute($from.before(-2), 'numeric', parentList.attrs.numeric)
          }

          return true
        },
      }
    },

    addKeyboardShortcuts() {
      return {
        ...this.parent?.(),

        Tab: () => this.editor.commands.sinkTaskItem(),
      }
    },

    addInputRules() {
      return [
        ...(this.parent?.() ?? []),

        new InputRule({
          find: TASK_IN_LIST_REGEX,
          handler: ({ state, range, match, chain }) => {
            const { $from } = state.selection
            const listItem = $from.node(-1)

            const isFirstParagraphOfListItem = $from.parent.type.name === 'paragraph'
              && listItem?.type.name === 'listItem'
              && $from.index(-1) === 0

            if (!isFirstParagraphOfListItem) {
              return null
            }

            chain()
              .deleteRange(range)
              .toggleTaskList()
              .updateAttributes(this.name, { checked: match[1]?.toLowerCase() === 'x' })
              .run()
          },
        }),
      ]
    },

    // tiptap's node view, except that toggling a focused checkbox (Space) keeps the focus on it
    // (tiptap's `change` handler always focuses the editor) and the checkbox's keys stay the checkbox's
    addNodeView() {
      const createNodeView = this.parent?.()

      if (!createNodeView) {
        return null
      }

      return props => {
        const nodeView = createNodeView(props)
        const label = nodeView.dom.querySelector('label')!
        const checkbox = label.querySelector('input')!

        // Capture phase on the label runs before tiptap's listener on the checkbox
        label.addEventListener('change', event => {
          const position = props.getPos()

          if (document.activeElement !== checkbox || !props.editor.isEditable || typeof position !== 'number') {
            return
          }

          event.stopPropagation()
          props.editor.view.dispatch(
            props.editor.state.tr.setNodeAttribute(position, 'checked', checkbox.checked),
          )
        }, { capture: true })

        return {
          ...nodeView,
          stopEvent: event => label.contains(event.target as Node),
        }
      }
    },
  }).configure({
    nested: true,
    ...options,
  })
}
