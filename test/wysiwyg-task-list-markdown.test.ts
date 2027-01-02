import type { JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

import { list } from '../app/extensions/list'

/**
 * Failure modes of the task list markdown round trip, for a task item whose text spans several lines
 * (`Shift + Enter` inserts a hard break, stored as `text  ` + newline + the rest at column 0):
 *
 * 1. The line after the break leaves the item and becomes a loose paragraph below the list.
 * 2. An indented continuation line becomes a second paragraph inside the item instead of the same line.
 * 3. Loading and saving again changes the stored markdown.
 * 4. The continuation swallows what follows: the next task item, a plain bullet, a heading, a quote,
 *    a code fence, or a paragraph after a blank line.
 * 5. A subtask nested under a multi-line item stops nesting, or later items start a new list.
 * 6. Numbered task items behave differently from bulleted ones.
 */

const manager = new MarkdownManager({
  extensions: [
    StarterKit.configure({
      bulletList: false,
      listItem: false,
      orderedList: false,
      listKeymap: false,
    }),
    ...list(),
  ],
  markedOptions: { gfm: true },
})

function parse(markdown: string) {
  return manager.parse(markdown) as JSONContent
}

function roundTrip(markdown: string) {
  return manager.serialize(parse(markdown))
}

function itemParagraphs(doc: JSONContent, listIndex = 0) {
  const taskList = doc.content?.filter(node => node.type === 'taskList')[listIndex]

  return taskList?.content?.map(item => item.content?.filter(node => node.type === 'paragraph').map(p => p.content?.map(node => node.type === 'text'
    ? node.text
    : node.type)))
}

describe('task list markdown with multi-line items', () => {
  it('saves a multi-line item the same way after reloading', () => {
    const saved = roundTrip('- [ ] First line  \nsecond line\n- [x] Next')

    expect(roundTrip(saved)).toBe(saved)
    expect(itemParagraphs(parse(saved))).toEqual([
      [
        ['First line', 'hardBreak', 'second line'],
      ],
      [
        ['Next'],
      ],
    ])
  })
})
