import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vitest'

import type { IWysiwygMention } from '../app/types/wysiwyg-mention.type'
import {
  inlineRichContentToText,
  inlineRichTextToContent,
  isInlineRichText,
} from '../app/functions/wysiwyg-inline-rich-text'

/**
 * Failure modes of the stored value <-> editor document conversion of the `inlineRich` Wysiwyg preset. The stored value
 * is the text widget's: plain text with inline HTML formatting, `\n` line breaks and `{{ … }}` references, rendered as
 * HTML by the page.
 *
 * 1. Plain text changes on a load/save cycle: whitespace, newlines, `&` or `<` in prose, mustache spacing.
 * 2. A value with markup the editor cannot hold (links, classes, unsupported styles, block HTML, comments) is taken in,
 *    and saving drops that markup.
 * 3. Text that only looks like markup (`a < b`, `x <3`, `&copy` without `;`) is treated as a tag or an entity.
 * 4. Entities are not decoded (the editor shows `&amp;`), or prose that reads like an entity or a tag is saved
 *    unescaped and renders as one.
 * 5. Formatting is lost or misnested: nested marks, a mark across a line break or a reference, adjacent runs with the
 *    same marks, marks given in a different order.
 * 6. A reference inside formatting is not a chip, or loses its formatting, or a chip is saved as its label.
 * 7. Broken HTML (an unclosed tag, a stray closing tag) throws or loses text.
 * 8. A style value breaks out of its attribute (`"` in a font family) when saved.
 * 9. The document holds empty text nodes or marks without values (ProseMirror rejects or keeps junk).
 * 10. The saved value contains a block wrapper (`<p>`), which the text widget rejects.
 */

const noData = {
  payloadKey: null,
  fnc: async () => [],
} as IWysiwygMention['loadData']

const mustache: IWysiwygMention = {
  char: '@',
  type: 'reference',
  loadData: noData,
  text: {
    pattern: /\{\{([\s\S]+?)\}\}/g,
    parse: match => {
      const id = match[1]!.trim()

      return id && !id.includes('{{')
        ? { id, label: id }
        : undefined
    },
    serialize: ({ id }) => `{{ ${id} }}`,
  },
}

const mentions = [mustache]

function roundTrip(value: string) {
  return inlineRichContentToText(inlineRichTextToContent(value, mentions), mentions)
}

function inline(value: string) {
  return inlineRichTextToContent(value, mentions).content![0]!.content ?? []
}

describe('formatting', () => {
  it('nests marks and keeps them over line breaks', () => {
    expect(inline('<strong>a <em>b\nc</em></strong>')).toEqual([
      {
        type: 'text',
        text: 'a ',
        marks: [
          { type: 'bold' },
        ],
      },
      {
        type: 'text',
        text: 'b',
        marks: [
          { type: 'bold' },
          { type: 'italic' },
        ],
      },
      {
        type: 'hardBreak',
        marks: [
          { type: 'bold' },
          { type: 'italic' },
        ],
      },
      {
        type: 'text',
        text: 'c',
        marks: [
          { type: 'bold' },
          { type: 'italic' },
        ],
      },
    ])
  })

  it('writes a text style in one order and escapes quotes in it', () => {
    const content: JSONContent = {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'x',
              marks: [
                {
                  type: 'textStyle',
                  attrs: {
                    letterSpacing: '1px',
                    fontFamily: '"Playfair Display"',
                    color: null,
                    fontSize: '20px',
                    lineHeight: null,
                  },
                },
              ],
            },
          ],
        },
      ],
    }

    expect(inlineRichContentToText(content, mentions))
      .toBe('<span style="font-size: 20px; font-family: &quot;Playfair Display&quot;; letter-spacing: 1px">x</span>')
  })
})

describe('references', () => {
  it('saves a chip as its source, inside its formatting', () => {
    expect(roundTrip('<em>{{ a.b }}</em> and {{c}}')).toBe('<em>{{ a.b }}</em> and {{c}}')
  })
})

describe('what the editor cannot hold', () => {
  it.each([
    '<a href="https://x.cz">link</a>',
    '<span class="text-primary">x</span>',
    '<span style="text-shadow: 0 0 2px red">x</span>',
    '<strong style="color: red">x</strong>',
    '<div>block</div>',
    '<p>para</p>',
    '<sup>2</sup>',
    'a <!-- note --> b',
    '<img src="x.png">',
  ])('refuses %j', value => {
    expect(isInlineRichText(value)).toBe(false)
  })
})
