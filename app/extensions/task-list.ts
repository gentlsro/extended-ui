import { findParentNode, mergeAttributes, parseIndentedBlocks } from '@tiptap/core'
import type { MarkdownLexerConfiguration, MarkdownToken } from '@tiptap/core'
import { TaskList } from '@tiptap/extension-list'
import type { TaskListOptions } from '@tiptap/extension-list'

/**
 * Matches a markdown task item, bulleted (`- [ ] Task`) or numbered (`1. [ ] Task`)
 */
const TASK_ITEM_MARKDOWN_REGEX = /^(\s*)([-+*]|\d+[.)])\s+\[([ x])\]\s(.*)$/i

type ITaskListToken = MarkdownToken & { numeric: boolean }

function tokenizeTaskList(src: string, lexer: MarkdownLexerConfiguration): ITaskListToken | undefined {
  const result = parseIndentedBlocks(
    src,
    {
      itemPattern: TASK_ITEM_MARKDOWN_REGEX,
      extractItemData: match => ({
        indentLevel: match[1]!.length,
        mainContent: match[4]!.trimStart(),
        checked: match[3]!.toLowerCase() === 'x',
        numeric: /\d/.test(match[2]!),
      }),
      createToken: (data, nestedTokens) => ({
        type: 'taskItem',
        raw: '',
        mainContent: data.mainContent,
        indentLevel: data.indentLevel,
        checked: data.checked,
        numeric: data.numeric,
        text: data.mainContent,
        tokens: lexer.inlineTokens(data.mainContent),
        nestedTokens,
      }),
      customNestedParser: content => {
        const nestedList = tokenizeTaskList(content, lexer)

        if (!nestedList) {
          return lexer.blockTokens(content)
        }

        // Only checkbox items are consumed, keep the rest (plain bullets, ...) as siblings
        const remainder = content.slice(nestedList.raw!.length)

        return remainder.trim() ? [nestedList, ...lexer.blockTokens(remainder)] : [nestedList]
      },
    },
    lexer,
  )

  if (!result) {
    return undefined
  }

  return {
    type: 'taskList',
    raw: result.raw,
    items: result.items,
    numeric: !!result.items[0]?.numeric,
  }
}

/**
 * Task list that is either bulleted (`<ul>`, `- [ ] Task`) or numbered (`<ol>`, `1. [ ] Task`),
 * toggling a numbered list into a task list keeps the numbering
 */
export function taskList(options?: Partial<TaskListOptions>) {
  return TaskList.extend({
    addAttributes() {
      return {
        ...this.parent?.(),

        numeric: {
          default: false,
          parseHTML: element => element.tagName === 'OL',
          // Expressed by the tag
          renderHTML: () => ({}),
        },
      }
    },

    parseHTML() {
      return [
        { tag: `ul[data-type="${this.name}"]`, priority: 51 },
        { tag: `ol[data-type="${this.name}"]`, priority: 51 },
      ]
    },

    renderHTML({ node, HTMLAttributes }) {
      return [
        node.attrs.numeric ? 'ol' : 'ul',
        mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, { 'data-type': this.name }),
        0,
      ]
    },

    addCommands() {
      return {
        ...this.parent?.(),

        // A numbered list becomes a numbered task list
        toggleTaskList: () => ({ state, chain }) => {
          const list = findParentNode(node => !!node.type.spec.group?.split(' ').includes('list'))(state.selection)
          const numeric = list?.node.type.name === 'orderedList'

          return chain()
            .toggleList(this.name, this.options.itemTypeName)
            .command(({ tr }) => {
              const taskList = findParentNode(node => node.type === this.type)(tr.selection)

              if (taskList && numeric) {
                tr.setNodeAttribute(taskList.pos, 'numeric', true)
              }

              return true
            })
            .run()
        },
      }
    },

    parseMarkdown: (token, h) => {
      return h.createNode('taskList', { numeric: !!token.numeric }, h.parseChildren(token.items || []))
    },

    markdownTokenizer: {
      name: 'taskList',
      level: 'block',
      start: src => {
        const index = src.match(/^\s*(?:[-+*]|\d+[.)])\s+\[[ x]\]\s/i)?.index

        return index ?? -1
      },
      tokenize: (src, _tokens, lexer) => tokenizeTaskList(src, lexer),
    },
  }).configure({
    ...options,
  })
}
