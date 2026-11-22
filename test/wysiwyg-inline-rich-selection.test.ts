import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vite-plus/test'

import { getInlineRichSelectionFormat } from '../app/functions/wysiwyg-inline-rich-selection'

/**
 * Failure modes of reading the formatting of a selection (the panel's current values, "Mixed" included):
 *
 * 1. A selection over two styles reports one of them (the first run) instead of "mixed".
 * 2. A line break inside the selection, which carries no marks, makes every mark "mixed" or off.
 * 3. A reference chip is ignored, so formatting that covers it reads as off, or a chip without formatting is missed.
 * 4. A text style present on some runs only reads as that value instead of mixed with the block's value (`null`).
 * 5. A text style mark whose attributes are all empty reads as a set value.
 * 6. An empty selection (a caret, or only line breaks) throws or reports "mixed".
 */

const text = (value: string, marks?: JSONContent['marks']): JSONContent => ({ type: 'text', text: value, ...(marks && { marks }) })
const bold = { type: 'bold' }
const italic = { type: 'italic' }
const style = (attrs: Record<string, string | null>) => ({ type: 'textStyle', attrs })

describe('marks', () => {
  it('reads a mark on every run as on, on none as off, on some as mixed', () => {
    const format = getInlineRichSelectionFormat([text('a', [bold, italic]), text('b', [bold])])

    expect(format.marks).toEqual({ bold: true, italic: 'mixed', underline: false, strike: false })
  })

  it('ignores line breaks', () => {
    const format = getInlineRichSelectionFormat([text('a', [bold]), { type: 'hardBreak' }, text('b', [bold])])

    expect(format.marks.bold).toBe(true)
  })

  it('counts reference chips with their own marks', () => {
    const chip = (marks?: JSONContent['marks']): JSONContent => ({ type: 'mention', attrs: { id: 'person.name', label: 'person.name' }, ...(marks && { marks }) })

    expect(getInlineRichSelectionFormat([text('Hi ', [bold]), chip([bold])]).marks.bold).toBe(true)
    expect(getInlineRichSelectionFormat([text('Hi ', [bold]), chip()]).marks.bold).toBe('mixed')
  })
})

describe('text styles', () => {
  it('reads one value on every run', () => {
    const format = getInlineRichSelectionFormat([
      text('a', [style({ fontFamily: '"Playfair Display", serif', color: '#f5a623' })]),
      text('b', [style({ fontFamily: '"Playfair Display", serif', color: '#f5a623' })]),
    ])

    expect(format.styles.fontFamily).toEqual({ value: '"Playfair Display", serif', isMixed: false, values: ['"Playfair Display", serif'] })
    expect(format.styles.color.value).toBe('#f5a623')
  })

  it('reads a value on some runs only as mixed with the block value (null)', () => {
    const format = getInlineRichSelectionFormat([text('a', [style({ fontSize: '40px' })]), text('b')])

    expect(format.styles.fontSize).toEqual({ value: null, isMixed: true, values: ['40px', null] })
  })

  it('reads two values as mixed, in order of appearance', () => {
    const format = getInlineRichSelectionFormat([text('a', [style({ color: 'red' })]), text('b', [style({ color: 'blue' })])])

    expect(format.styles.color).toEqual({ value: null, isMixed: true, values: ['red', 'blue'] })
  })

  it('reads the background colour like the other styles', () => {
    const format = getInlineRichSelectionFormat([text('a', [style({ backgroundColor: '#fff3c4' })]), text('b')])

    expect(format.styles.backgroundColor).toEqual({ value: null, isMixed: true, values: ['#fff3c4', null] })
  })

  it('reads an empty text style as unset', () => {
    const format = getInlineRichSelectionFormat([text('a', [style({ color: null, fontSize: null })])])

    expect(format.styles.color).toEqual({ value: null, isMixed: false, values: [null] })
  })
})

describe('empty selections', () => {
  it('reads nothing as all off and unset', () => {
    for (const nodes of [[], [{ type: 'hardBreak' }]]) {
      const format = getInlineRichSelectionFormat(nodes)

      expect(format.marks).toEqual({ bold: false, italic: false, underline: false, strike: false })
      expect(format.styles.fontSize).toEqual({ value: null, isMixed: false, values: [] })
    }
  })
})
