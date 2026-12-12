import type { JSONContent } from '@tiptap/core'
import { MarkdownManager } from '@tiptap/markdown'
import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

import { alignableBlocks, textAlignment } from '../app/extensions/text-alignment'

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

describe('text alignment in markdown', () => {
  it('writes it back unchanged', () => {
    const markdown = '{align:center}Centered **bold**\n\n## {align:justify}Heading\n\nPlain'

    expect(manager.serialize(parse(markdown))).toBe(markdown)
  })
})
