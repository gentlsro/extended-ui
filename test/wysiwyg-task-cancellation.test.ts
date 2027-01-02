import { MarkdownManager } from '@tiptap/markdown'
import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

import { list } from '../app/extensions/list'
import { createEditorParser } from '../app/extensions/markdown'

const extensions = [
  StarterKit.configure({
    bulletList: false,
    listItem: false,
    orderedList: false,
    listKeymap: false,
  }),
  ...list(),
]
const manager = new MarkdownManager({
  extensions,
  marked: createEditorParser(),
  markedOptions: { gfm: true },
})

function roundTrip(markdown: string) {
  return manager.serialize(manager.parse(markdown))
}

describe('cancelled tasks', () => {
  it('keeps numbered parents and subtasks independent', () => {
    const saved = roundTrip('1. [ ] ~~Parent~~\n  - [ ] Child\n2. [ ] Next\n  - [-] Cancelled')
    expect(saved).toBe('1. [-] Parent\n  - [ ] Child\n2. [ ] Next\n  - [-] Cancelled')
    expect(roundTrip(saved)).toBe(saved)
  })
})
