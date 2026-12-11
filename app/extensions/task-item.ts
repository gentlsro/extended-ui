import { InputRule, renderNestedMarkdownContent } from '@tiptap/core'
import type { Command, JSONContent } from '@tiptap/core'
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
 * Matches a task marker typed at the start of a list item
 */
const TASK_IN_LIST_REGEX = /^\s*\[([ x-]?)\]\s$/i

function hasStrike(node: JSONContent) {
  return node.marks?.some(mark => mark.type === 'strike')
}

function isLabel(node: JSONContent) {
  return node.type === 'mention' || (node.type === 'text' && !!node.text?.trim())
}

// Only the first paragraph is the task's label. Ignore breaks, whitespace
// and attachments. Nested items have their own status.
function cancelledTask(node: JSONContent) {
  const [title, ...children] = node.content ?? []
  if (node.attrs?.checked || !title?.content) {
    return
  }

  const label = title.content.filter(isLabel)
  if (!label.length || !label.every(hasStrike)) {
    return
  }

  // The marker carries the strike. Keep other marks and the live document intact.
  const content = title.content.map(part => ({
    ...part,
    marks: part.marks?.filter(mark => mark.type !== 'strike'),
  }))

  return {
    ...node,
    content: [
      { ...title, content },
      ...children,
    ],
  }
}

// A new task starts open even if the previous one ended in struck text.
export const splitTaskItem: Command = ({ commands, tr, dispatch }) => {
  const split = commands.splitListItem('taskItem')
  const strike = tr.doc.type.schema.marks.strike
  if (split && dispatch && strike && !tr.selection.$from.parent.content.size) {
    tr.removeStoredMark(strike)
  }

  return split
}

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

    parseMarkdown: (token, h) => {
      const content = h.parseInline(token.tokens ?? [])
      if (!token.tokens?.length && token.text) {
        content.push(h.createTextNode(token.text))
      }

      if (token.cancelled) {
        for (const part of content) {
          if (isLabel(part) && !hasStrike(part)) {
            part.marks = [
              ...(part.marks ?? []),
              { type: 'strike' },
            ]
          }
        }
      }

      return h.createNode('taskItem', { checked: !!token.checked }, [
        h.createNode('paragraph', {}, content),
        ...h.parseChildren(token.nestedTokens ?? []),
      ])
    },

    renderMarkdown: (node, h, ctx) => {
      const marker = ctx?.meta?.parentAttrs?.numeric
        ? `${(ctx.index ?? 0) + 1}. `
        : '- '
      const cancelled = cancelledTask(node)
      if (cancelled) {
        return renderNestedMarkdownContent(cancelled, h, `${marker}[-] `)
      }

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

        Enter: () => this.editor.commands.command(splitTaskItem),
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

            const cancelled = match[1] === '-'
            const inTask = listItem.type === this.type
            const inList = inTask || listItem.type.name === 'listItem'
            if ($from.parent.type.name !== 'paragraph' || (inList && $from.index(-1) !== 0)
              || (!cancelled && listItem.type.name !== 'listItem')) {
              return null
            }

            const task = chain().deleteRange(range)
            if (!inTask) {
              task.toggleTaskList()
            }
            task.updateAttributes(this.name, { checked: match[1]?.toLowerCase() === 'x' })
            if (cancelled) {
              task.command(({ tr }) => {
                const title = tr.selection.$from
                const strike = state.schema.mark('strike')
                if (title.parent.content.size) {
                  tr.addMark(title.start(), title.end(), strike)
                } else {
                  // Appending a trailing paragraph would clear the stored
                  // strike before the first letter. Defer it to the next edit.
                  tr.setMeta('skipTrailingNode', true)
                }
                tr.addStoredMark(strike)

                return true
              })
            }
            task.run()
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
