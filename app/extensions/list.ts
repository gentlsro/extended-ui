import { Extension, findParentNode } from '@tiptap/core'
import { ListItem, ListKit } from '@tiptap/extension-list'
import type { ListKitOptions } from '@tiptap/extension-list'
import { Fragment } from '@tiptap/pm/model'
import { NodeSelection, Plugin, TextSelection } from '@tiptap/pm/state'

// Extensions
import { taskItem } from './task-item'
import { taskList } from './task-list'

declare module '@tiptap/core' {
  // eslint-disable-next-line ts/consistent-type-definitions -- Tiptap requires interface for module augmentation
  interface Commands<ReturnType> {
    listItemReorder: {
      /**
       * Moves the list item around the selection (with its sub-items) past its previous or next sibling
       */
      moveListItem: (direction: 'up' | 'down') => ReturnType
    }
  }
}

const LIST_ITEM_TYPES = ['listItem', 'taskItem']

/**
 * Reordering list items
 * - `Alt-ArrowUp` / `Alt-ArrowDown` move the item around the cursor within its list, keeping the cursor in it
 * - dragging (the grip is styled in `wysiwyg.style.scss`): the caret is placed at the end of the dropped item;
 *   ProseMirror selects the dropped node, so typing would replace the whole item
 */
const listItemReorder = Extension.create({
  name: 'listItemReorder',

  addCommands() {
    return {
      moveListItem: direction => ({ tr, dispatch }) => {
        const item = findParentNode(node => LIST_ITEM_TYPES.includes(node.type.name))(tr.selection)

        if (!item) {
          return false
        }

        const $item = tr.doc.resolve(item.pos)
        const siblingIndex = $item.index() + (direction === 'up' ? -1 : 1)
        const sibling = $item.parent.maybeChild(siblingIndex)

        if (!sibling) {
          return false
        }

        if (dispatch) {
          const { from, to } = tr.selection
          const start = direction === 'up' ? item.pos - sibling.nodeSize : item.pos
          const itemStart = direction === 'up' ? start : start + sibling.nodeSize
          const swapped = direction === 'up' ? [item.node, sibling] : [sibling, item.node]

          tr.replaceWith(start, start + item.node.nodeSize + sibling.nodeSize, Fragment.from(swapped))
            .setSelection(TextSelection.create(tr.doc, itemStart + from - item.pos, itemStart + to - item.pos))
            .scrollIntoView()
        }

        return true
      },
    }
  },

  addKeyboardShortcuts() {
    return {
      'Alt-ArrowUp': () => this.editor.commands.moveListItem('up'),
      'Alt-ArrowDown': () => this.editor.commands.moveListItem('down'),
    }
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        appendTransaction: (transactions, _, state) => {
          const { selection } = state
          const isDrop = transactions.some(tr => tr.getMeta('uiEvent') === 'drop')

          if (!isDrop || !(selection instanceof NodeSelection) || !LIST_ITEM_TYPES.includes(selection.node.type.name)) {
            return null
          }

          // Enter the list item and its first paragraph, then skip the paragraph's content
          const paragraphEnd = selection.from + 2 + (selection.node.firstChild?.content.size ?? 0)

          return state.tr.setSelection(TextSelection.create(state.doc, paragraphEnd))
        },
      }),
    ]
  },
})

/**
 * Bullet, numbered and task lists; list items are reordered by dragging their grip or with Alt+ArrowUp/Down
 */
export function list(options?: Partial<ListKitOptions>) {
  const {
    listItem: listItemOptions,
    taskItem: taskItemOptions,
    taskList: taskListOptions,
    ...listKitOptions
  } = options ?? {}

  return [
    ListKit.configure({
      ...listKitOptions,
      listItem: false,
      taskItem: false,
      taskList: false,
    }),
    ...(listItemOptions === false ? [] : [ListItem.extend({ draggable: true }).configure(listItemOptions)]),
    ...(taskItemOptions === false ? [] : [taskItem(taskItemOptions)]),
    ...(taskListOptions === false ? [] : [taskList(taskListOptions)]),
    listItemReorder,
  ]
}
