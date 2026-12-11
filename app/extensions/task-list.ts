import { findParentNode, mergeAttributes } from '@tiptap/core'
import type { MarkdownLexerConfiguration, MarkdownToken } from '@tiptap/core'
import { TaskList } from '@tiptap/extension-list'
import type { TaskListOptions } from '@tiptap/extension-list'

/**
 * Matches a markdown task item, bulleted (`- [ ] Task`) or numbered (`1. [ ] Task`)
 */
const TASK_ITEM_MARKDOWN_REGEX = /^(\s*)([-+*]|\d+[.)])\s+\[([ x-])\]\s(.*)$/i
const TASK_START = /^\s*(?:[-+*]|\d+[.)])\s+\[[ x-]\]\s/i
const PLAIN_LIST_BEFORE_TASK = /^(?:(?:[-+*]|\d+[.)])[ \t].*\n+)+?(?=(?:[-+*]|\d+[.)])[ \t]+\[[ x-]\]\s)/i

/**
 * Block-level HTML that starts a block of its own (CommonMark HTML blocks 1–6), inline HTML such as
 * a pasted `<img>` or a mention `<span>` continues the item's text instead
 */
const BLOCK_HTML_TAGS = 'address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|pre|script|search|section|style|summary|table|tbody|td|textarea|tfoot|th|thead|title|tr|track|ul'

/**
 * Lines that start a block of their own: a list item, heading, quote, code fence, HTML block or rule
 */
const BLOCK_START_MARKDOWN_REGEX = new RegExp(
  `^\\s*(?:(?:[-+*]|\\d+[.)])(?:\\s|$)|#{1,6}(?:\\s|$)|>|\`\`\`|~~~|<(?:!|\\?|/?(?:${BLOCK_HTML_TAGS})(?:[\\s/>]|$))|(?:[-*_][ \\t]*){3,}$)`,
  'i',
)

/**
 * Nested content is indented by this much past its item
 */
const NESTED_INDENT_SIZE = 2

type ITaskListToken = MarkdownToken & { numeric: boolean }

function getIndent(line: string) {
  return line.match(/^\s*/)![0].length
}

/**
 * Splits task items off the start of `src`. Lines right after an item that do not start a block continue
 * its text, as `Shift + Enter` writes them (`text  ` + newline + the rest at column 0). Lines indented
 * past the item, and blank lines followed by such lines, are its nested content.
 */
function parseTaskItems(src: string, lexer: MarkdownLexerConfiguration) {
  const lines = src.split('\n')
  const items: MarkdownToken[] = []
  let raw = ''
  let index = 0

  function consume() {
    raw += `${lines[index]}\n`
    index++
  }

  while (index < lines.length) {
    const match = lines[index]!.match(TASK_ITEM_MARKDOWN_REGEX)

    if (!match) {
      if (items.length) {
        break
      }

      if (lines[index]!.trim()) {
        return undefined
      }

      consume()
      continue
    }

    const indentLevel = match[1]!.length
    const contentLines = [
      match[4]!.trimStart(),
    ]

    consume()

    while (index < lines.length && lines[index]!.trim() && !BLOCK_START_MARKDOWN_REGEX.test(lines[index]!)) {
      contentLines.push(lines[index]!.trimStart())
      consume()
    }

    const nestedLines: string[] = []

    while (index < lines.length) {
      const line = lines[index]!

      if (!line.trim()) {
        const nextLine = lines.slice(index + 1).find(next => next.trim())

        if (!nextLine || getIndent(nextLine) <= indentLevel) {
          break
        }
      } else if (getIndent(line) <= indentLevel) {
        break
      }

      nestedLines.push(line.slice(indentLevel + NESTED_INDENT_SIZE))
      consume()
    }

    const mainContent = contentLines.join('\n')
    const nestedContent = nestedLines.join('\n')

    items.push({
      type: 'taskItem',
      raw: '',
      mainContent,
      indentLevel,
      checked: match[3]!.toLowerCase() === 'x',
      cancelled: match[3] === '-',
      numeric: /\d/.test(match[2]!),
      text: mainContent,
      tokens: lexer.inlineTokens(mainContent),
      nestedTokens: nestedContent.trim()
        ? parseNestedContent(nestedContent, lexer)
        : undefined,
    })
  }

  return items.length
    ? { items, raw }
    : undefined
}

function parseNestedContent(content: string, lexer: MarkdownLexerConfiguration) {
  const nestedList = tokenizeTaskList(content, lexer)

  if (!nestedList) {
    return lexer.blockTokens(content)
  }

  // Only checkbox items are consumed, keep the rest (plain bullets, ...) as siblings
  const remainder = content.slice(nestedList.raw!.length)

  return remainder.trim()
    ? [
        nestedList,
        ...lexer.blockTokens(remainder),
      ]
    : [nestedList]
}

function tokenizeTaskList(src: string, lexer: MarkdownLexerConfiguration): ITaskListToken | undefined {
  // Marked passes the whole remaining document for every block. Only split
  // it into lines when a task actually starts here.
  if (!TASK_START.test(src)) {
    return
  }

  const result = parseTaskItems(src, lexer)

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
      start: src => src.search(TASK_START),
      tokenize: (src, _tokens, lexer) => {
        const tasks = tokenizeTaskList(src, lexer)
        if (tasks) {
          return tasks
        }

        // Marked otherwise consumes a following [-] as literal bullet text.
        // Let it parse the preceding list, then resume at the cancelled task.
        const prefix = src.match(PLAIN_LIST_BEFORE_TASK)?.[0]
        if (prefix) {
          return lexer.blockTokens(prefix)[0]
        }
      },
    },
  }).configure({
    ...options,
  })
}
