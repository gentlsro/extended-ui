import type { JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

import { alignableBlocks, textAlignment } from '../app/extensions/text-alignment'
import { wysiwygMarkdownToHtml } from '../app/functions/wysiwyg-markdown-to-html'

/**
 * Markdown has no syntax for alignment, so it was dropped on save. `{align:…}` opens an aligned paragraph or
 * heading; left (the default) writes nothing
 */

const manager = new MarkdownManager({
  extensions: [
    StarterKit.configure({ paragraph: false, heading: false }),
    ...alignableBlocks(),
    textAlignment(),
  ],
  markedOptions: { gfm: true },
})

function parse(markdown: string) {
  return manager.parse(markdown) as JSONContent
}

function aligned(doc: JSONContent) {
  return doc.content?.map(node => [node.type, node.attrs?.textAlign ?? null, node.content?.[0]?.text])
}

describe('text alignment in markdown', () => {
  it('reads aligned paragraphs and headings', () => {
    const doc = parse('{align:center}Centered\n\n## {align:right}Right heading\n\nPlain')

    expect(aligned(doc)).toEqual([
      ['paragraph', 'center', 'Centered'],
      ['heading', 'right', 'Right heading'],
      ['paragraph', null, 'Plain'],
    ])
  })

  it('writes it back unchanged', () => {
    const markdown = '{align:center}Centered **bold**\n\n## {align:justify}Heading\n\nPlain'

    expect(manager.serialize(parse(markdown))).toBe(markdown)
  })

  it('writes nothing for left, the default', () => {
    const doc: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          attrs: { textAlign: 'left' },
          content: [
            { type: 'text', text: 'Left' },
          ],
        },
      ],
    }

    expect(manager.serialize(doc)).toBe('Left')
  })

  it('keeps a marker in the middle of a line as text', () => {
    const doc = parse('Use {align:center} at the start')

    expect(doc.content?.[0]?.attrs?.textAlign ?? null).toBeNull()
    expect(doc.content?.[0]?.content?.map(node => node.text).join('')).toBe('Use {align:center} at the start')
  })

  it('renders aligned blocks to HTML', () => {
    expect(wysiwygMarkdownToHtml('{align:center}Centered\n\n# {align:right}Title')).toBe(
      '<p style="text-align: center">Centered</p>\n<h1 style="text-align: right">Title</h1>\n',
    )
    expect(wysiwygMarkdownToHtml('Use {align:center} here')).toBe('<p>Use {align:center} here</p>\n')
  })
})
