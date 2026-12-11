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
  it('uses the cancellation marker for a fully struck label and restores the mark on load', () => {
    const saved = roundTrip('- [ ] ~~ImageZoomPreview drawing tools~~')
    expect(saved).toBe('- [-] ImageZoomPreview drawing tools')
    const item = manager.parse(saved).content![0]!.content![0]!
    expect(item.attrs?.checked).toBe(false)
    expect(item.content![0]!.content![0]!.marks).toEqual([
      { type: 'strike' },
    ])
    expect(roundTrip(saved)).toBe(saved)
  })

  it('ignores whitespace and breaks between styled runs and retains links and bold', () => {
    const saved = roundTrip('- [ ] ~~**First**~~ ~~part~~  \n~~[second](https://example.com)~~')
    expect(saved).toBe('- [-] **First** part  \n[second](https://example.com)')
    expect(roundTrip(saved)).toBe(saved)
  })

  it('preserves partial strikes, checked tasks and empty labels', () => {
    for (const line of ['- [ ] ~~Start~~ here', '- [ ] ~~First~~  \nsecond', '- [x] ~~Done~~']) {
      expect(roundTrip(line)).toBe(line)
    }
    expect(roundTrip('- [ ] ')).not.toContain('[-]')
  })

  it('keeps numbered parents and subtasks independent', () => {
    const saved = roundTrip('1. [ ] ~~Parent~~\n  - [ ] Child\n2. [ ] Next\n  - [-] Cancelled')
    expect(saved).toBe('1. [-] Parent\n  - [ ] Child\n2. [ ] Next\n  - [-] Cancelled')
    expect(roundTrip(saved)).toBe(saved)
  })

  it('recognizes cancellation after an ordinary list item', () => {
    const saved = roundTrip('- Plain\n- [-] Cancelled\n- [ ] Open')
    expect(saved).toBe('- Plain\n\n- [-] Cancelled\n- [ ] Open')
    expect(roundTrip(saved)).toBe(saved)
  })
})
