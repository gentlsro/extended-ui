import { getSchema } from '@tiptap/core'
import { EditorState } from '@tiptap/pm/state'
import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

import { documentMatches, replaceMatch } from '../app/extensions/document-search'

const schema = getSchema([StarterKit])
const doc = schema.node('doc', null, [
  schema.node('paragraph', null, [
    schema.text('a['),
    schema.text('B]', [
      schema.mark('bold'),
    ]),
    schema.node('hardBreak'),
    schema.text('a[b]'),
  ]),
  schema.node('paragraph', null, [
    schema.text('end'),
  ]),
])

describe('document search', () => {
  it('keeps styled ends when a replacement grows, shrinks or removes its middle', () => {
    const bold = schema.mark('bold')
    const link = schema.mark('link', { href: 'https://example.com' })
    const article = schema.node('doc', null, [
      schema.node('paragraph', null, [
        schema.text('Read ', [bold]),
        schema.text('this'),
        schema.text(' guide', [link]),
      ]),
    ])
    const { tr } = EditorState.create({ doc: article })
    for (const middle of ['a much longer', 'my', '']) {
      replaceMatch(tr, { from: 1, to: tr.doc.content.size - 1 }, `Read ${middle} guide`)
      const paragraph = tr.doc.firstChild!
      expect(paragraph.firstChild?.eq(schema.text('Read ', [bold]))).toBe(true)
      expect(paragraph.lastChild?.eq(schema.text(' guide', [link]))).toBe(true)
      expect(paragraph.textContent).toBe(`Read ${middle} guide`)
    }
  })

  it('never splits an emoji across styles or edits an identical match', () => {
    const { tr } = EditorState.create({ doc })
    const match = { from: 1, to: 5 }
    replaceMatch(tr, match, 'a[B]')
    expect(tr.docChanged).toBe(false)
    replaceMatch(tr, match, '👩‍💻🚀')
    expect(tr.doc.firstChild?.child(0).text).toBe('👩‍💻')
    expect(tr.doc.firstChild?.child(1).text).toBe('🚀')
    expect(tr.doc.firstChild?.child(1).marks[0]?.type.name).toBe('bold')
  })

  it('finds overlapping matches using ProseMirror offsets for Unicode text', () => {
    const text = schema.node('doc', null, [
      schema.node('paragraph', null, [
        schema.text('🍎🍎🍎'),
      ]),
    ])
    expect(documentMatches(text, { query: '🍎🍎', matchCase: false })).toEqual([
      { from: 1, to: 5 },
      { from: 3, to: 7 },
    ])
  })

  it('finds literal text across marks and preserves document positions', () => {
    expect(documentMatches(doc, { query: 'a[b]', matchCase: false })).toEqual([
      { from: 1, to: 5 },
      { from: 6, to: 10 },
    ])
    expect(documentMatches(doc, { query: 'a[b]', matchCase: true })).toEqual([
      { from: 6, to: 10 },
    ])
  })

  it('never replaces through inline nodes or paragraph boundaries', () => {
    for (const query of [']a', ']end', '']) {
      expect(documentMatches(doc, { query, matchCase: false })).toEqual([])
    }
  })
})
