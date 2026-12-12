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

  it('never replaces through inline nodes or paragraph boundaries', () => {
    for (const query of [']a', ']end', '']) {
      expect(documentMatches(doc, { query, matchCase: false })).toEqual([])
    }
  })
})
