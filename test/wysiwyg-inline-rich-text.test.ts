import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vite-plus/test'

import type { IWysiwygMention } from '../app/types/wysiwyg-mention.type'
import {
  canonicalizeInlineRichText,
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

const noData = { payloadKey: null, fnc: async () => [] } as IWysiwygMention['loadData']

const mustache: IWysiwygMention = {
  char: '@',
  type: 'reference',
  loadData: noData,
  text: {
    pattern: /\{\{([\s\S]+?)\}\}/g,
    parse: match => {
      const id = match[1]!.trim()

      return id && !id.includes('{{') ? { id, label: id } : undefined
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

describe('plain text', () => {
  it.each([
    '',
    'Hello',
    '  two  spaces  ',
    'line one\nline two',
    '\n\nblank lines\n\n',
    'Tom & Jerry',
    'a < b and c > d',
    'x <3 y',
    '&copy without semicolon',
    'Hi {{ user.value.name }}!',
    'Hi {{user.value.name}}!',
    '$& $1 $$',
  ])('keeps %j unchanged', value => {
    expect(isInlineRichText(value)).toBe(true)
    expect(roundTrip(value)).toBe(value)
  })

  it('makes an empty paragraph of an empty value, without empty text nodes', () => {
    expect(inlineRichTextToContent('', mentions)).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] })
    expect(inline('a\n\nb').every(node => node.type !== 'text' || node.text)).toBe(true)
  })

  it('never writes a block wrapper', () => {
    expect(roundTrip('Hello')).not.toMatch(/<p\b/)
  })
})

describe('entities', () => {
  it('decodes entities for the editor', () => {
    expect(inline('Tom &amp; Jerry &lt;3 &#169; &#xA9;&nbsp;x')).toEqual([
      { type: 'text', text: 'Tom & Jerry <3 © © x' },
    ])
  })

  it('escapes only what would read as markup or an entity', () => {
    const content: JSONContent = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a <b> & c &amp; d < e f' }] }],
    }

    const text = inlineRichContentToText(content, mentions)

    expect(text).toBe('a &lt;b> & c &amp;amp; d < e&nbsp;f')
    expect(roundTrip(text)).toBe(text)
  })

  it('canonicalizes the escaped forms an unedited value may have', () => {
    expect(canonicalizeInlineRichText('Tom &amp; Jerry', mentions)).toBe('Tom & Jerry')
  })
})

describe('formatting', () => {
  it('reads the supported tags as marks', () => {
    expect(inline('<strong>a</strong><b>b</b><em>c</em><i>d</i><u>e</u><s>f</s><del>g</del><strike>h</strike>')).toEqual([
      { type: 'text', text: 'a', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'b', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'c', marks: [{ type: 'italic' }] },
      { type: 'text', text: 'd', marks: [{ type: 'italic' }] },
      { type: 'text', text: 'e', marks: [{ type: 'underline' }] },
      { type: 'text', text: 'f', marks: [{ type: 'strike' }] },
      { type: 'text', text: 'g', marks: [{ type: 'strike' }] },
      { type: 'text', text: 'h', marks: [{ type: 'strike' }] },
    ])
  })

  it('reads span styles as a text style', () => {
    expect(inline('<span style="color: #f5a623; font-size: 24px; font-family: &quot;Playfair Display&quot;, serif; letter-spacing: 0.02em">x</span>')).toEqual([
      {
        type: 'text',
        text: 'x',
        marks: [{
          type: 'textStyle',
          attrs: { color: '#f5a623', fontSize: '24px', fontFamily: '"Playfair Display", serif', letterSpacing: '0.02em' },
        }],
      },
    ])
  })

  it('reads a background colour as a text style, written after the other styles', () => {
    expect(inline('<span style="background-color: #fff3c4">x</span>')).toEqual([
      { type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { backgroundColor: '#fff3c4' } }] },
    ])
    expect(roundTrip('<span style="color: red; background-color: #fff3c4">x</span>')).toBe('<span style="color: red; background-color: #fff3c4">x</span>')
    expect(roundTrip('<span style="background-color: #fff3c4; color: red">x</span>')).toBe('<span style="color: red; background-color: #fff3c4">x</span>')
  })

  it('reads a line height as a text style, written after the letter spacing', () => {
    expect(inline('<span style="line-height: 1.1">x</span>')).toEqual([
      { type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { lineHeight: '1.1' } }] },
    ])
    expect(roundTrip('<span style="line-height: 1.1; letter-spacing: 1px; color: red">x</span>')).toBe('<span style="color: red; letter-spacing: 1px; line-height: 1.1">x</span>')
  })

  it('reads weight, uppercase, border, radius and padding (per side, as blocks store them) as text styles, written in one order', () => {
    const value = '<span style="font-weight: 600; text-transform: uppercase; border-top-width: 1px; border-right-width: 1px; border-bottom-width: 1px; border-left-width: 1px; border-style: solid; border-color: #f5a623; border-top-left-radius: 4px; border-top-right-radius: 4px; border-bottom-right-radius: 4px; border-bottom-left-radius: 4px; padding-top: 0; padding-right: 4px; padding-bottom: 0; padding-left: 4px">x</span>'

    expect(inline(value)[0]!.marks![0]!.attrs).toEqual({
      fontWeight: '600',
      textTransform: 'uppercase',
      borderTopWidth: '1px',
      borderRightWidth: '1px',
      borderBottomWidth: '1px',
      borderLeftWidth: '1px',
      borderStyle: 'solid',
      borderColor: '#f5a623',
      borderTopLeftRadius: '4px',
      borderTopRightRadius: '4px',
      borderBottomRightRadius: '4px',
      borderBottomLeftRadius: '4px',
      paddingTop: '0',
      paddingRight: '4px',
      paddingBottom: '0',
      paddingLeft: '4px',
    })
    expect(roundTrip(value)).toBe(value)
    expect(roundTrip('<span style="padding-left: 4px; color: red">x</span>')).toBe('<span style="color: red; padding-left: 4px">x</span>')
  })

  it('refuses the shorthands it does not edit', () => {
    expect(isInlineRichText('<span style="border: 1px solid red">x</span>')).toBe(false)
    expect(isInlineRichText('<span style="padding: 4px">x</span>')).toBe(false)
  })

  it('nests marks and keeps them over line breaks', () => {
    expect(inline('<strong>a <em>b\nc</em></strong>')).toEqual([
      { type: 'text', text: 'a ', marks: [{ type: 'bold' }] },
      { type: 'text', text: 'b', marks: [{ type: 'bold' }, { type: 'italic' }] },
      { type: 'hardBreak', marks: [{ type: 'bold' }, { type: 'italic' }] },
      { type: 'text', text: 'c', marks: [{ type: 'bold' }, { type: 'italic' }] },
    ])
  })

  it('reads <br> as a line break and saves it as a newline', () => {
    expect(roundTrip('a<br>b<br/>c<br />d')).toBe('a\nb\nc\nd')
  })

  it.each([
    'SYSTÉMY, NA KTERÝCH\n<span style="color: #f5a623; font-family: \'Playfair Display\'"><em>vaše firma běží</em></span>',
    '<strong>bold <em>both</em></strong> plain',
    '<span style="color: red">a</span><span style="color: blue">b</span>',
    '<strong>a\nb</strong>',
  ])('keeps %j unchanged', value => {
    expect(roundTrip(value)).toBe(value)
  })

  it('merges adjacent runs with the same marks and orders marks one way', () => {
    expect(roundTrip('<b>a</b><b>b</b>')).toBe('<strong>ab</strong>')
    expect(roundTrip('<em><strong>x</strong></em>')).toBe('<strong><em>x</em></strong>')
    expect(roundTrip('<strong><span style="color: red">x</span></strong>')).toBe('<span style="color: red"><strong>x</strong></span>')
  })

  it('writes a text style in one order and escapes quotes in it', () => {
    const content: JSONContent = {
      type: 'doc',
      content: [{
        type: 'paragraph',
        content: [{
          type: 'text',
          text: 'x',
          marks: [{ type: 'textStyle', attrs: { letterSpacing: '1px', fontFamily: '"Playfair Display"', color: null, fontSize: '20px', lineHeight: null } }],
        }],
      }],
    }

    expect(inlineRichContentToText(content, mentions))
      .toBe('<span style="font-size: 20px; font-family: &quot;Playfair Display&quot;; letter-spacing: 1px">x</span>')
  })

  it('drops a text style without values', () => {
    const content: JSONContent = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'textStyle', attrs: { color: null } }] }] }],
    }

    expect(inlineRichContentToText(content, mentions)).toBe('x')
  })
})

describe('references', () => {
  it('makes chips of references inside formatting, with the formatting', () => {
    expect(inline('<strong>Hi {{ user.name }}</strong>')).toEqual([
      { type: 'text', text: 'Hi ', marks: [{ type: 'bold' }] },
      {
        type: 'mention',
        attrs: { id: 'user.name', label: 'user.name', mentionType: 'reference', source: '{{ user.name }}' },
        marks: [{ type: 'bold' }],
      },
    ])
  })

  it('saves a chip as its source, inside its formatting', () => {
    expect(roundTrip('<em>{{ a.b }}</em> and {{c}}')).toBe('<em>{{ a.b }}</em> and {{c}}')
  })
})

describe('broken HTML', () => {
  it('closes an unclosed tag at the end', () => {
    expect(roundTrip('<strong>open')).toBe('<strong>open</strong>')
  })

  it('ignores a stray closing tag', () => {
    expect(roundTrip('a</em>b')).toBe('ab')
  })

  it('closes inner tags with their outer tag', () => {
    expect(roundTrip('<strong>a<em>b</strong>c')).toBe('<strong>a<em>b</em></strong>c')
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
