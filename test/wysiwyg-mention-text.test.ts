import { describe, expect, it } from 'vitest'

import type { IWysiwygMention } from '../app/types/wysiwyg-mention.type'
import {
  findWysiwygMentionTextMatches,
  wysiwygContentToMentionText,
  wysiwygMentionTextToContent,
} from '../app/functions/wysiwyg-mention-text'

/**
 * Failure modes of the plain-text <-> editor-document conversion used by the inline Wysiwyg:
 *
 * 1. Stored text changes on a load/save cycle without an edit (whitespace, newlines, mustache spacing).
 * 2. A match the mention type rejects (or text without a text config) becomes a chip anyway.
 * 3. Overlapping matches from several mention types produce overlapping or duplicated chips.
 * 4. Regex state leaks: a pattern without the `g` flag, a reused global regex (`lastIndex`), or a
 *    pattern that can match the empty string hangs or skips matches.
 * 5. `$&`, `$1` in surrounding text get interpreted as replacement tokens.
 * 6. The document contains empty text nodes (ProseMirror rejects them).
 * 7. Serialization loses a chip when its mention type is gone or it has no stored source.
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

function roundTrip(text: string, mentions: IWysiwygMention[] = [mustache]) {
  return wysiwygContentToMentionText(wysiwygMentionTextToContent(text, mentions), mentions)
}

describe('wysiwyg mention text round trip', () => {
  it.each([
    '',
    '  two  spaces\ttab  ',
    '\n\nleading newlines',
    'trailing newlines\n\n',
    '{{a}}{{b}}',
    '{{ a\n}}',
    'unclosed {{ a',
    '{{ a {{ b }}',
    '<strong>x</strong> {{ y }}',
    'price $& $1 {{ p }} $$',
    '{{ $t(\'general.day\', { count: 1 }) }}',
    'emoji 👋 {{ x }} ✓',
  ])('keeps %j identical', text => {
    expect(roundTrip(text)).toBe(text)
  })
})

describe('wysiwyg mention text matches', () => {
  it('ignores empty matches without hanging', () => {
    const empty: IWysiwygMention = {
      ...mustache,
      type: 'empty',
      text: {
        ...mustache.text!,
        pattern: /x*/g,
        parse: () => ({ id: 'x' }),
      },
    }

    expect(findWysiwygMentionTextMatches('abc x', [empty]).map(match => match.source)).toEqual(['x'])
  })

  it('resolves overlaps by earliest start, then by mention order', () => {
    const create = (type: string, pattern: RegExp): IWysiwygMention => ({
      ...mustache,
      type,
      text: {
        ...mustache.text!,
        pattern,
        parse: () => ({ id: type }),
      },
    })
    const short = create('short', /\{\{ a \}\}/g)
    const long = create('long', /\{\{ a \}\} y/g)
    const later = create('later', /a \}\} y z/g)

    expect(findWysiwygMentionTextMatches('x {{ a }} y z', [long, short]).map(match => match.mention.type))
      .toEqual(['long'])
    expect(findWysiwygMentionTextMatches('x {{ a }} y z', [short, long]).map(match => match.mention.type))
      .toEqual(['short'])
    expect(findWysiwygMentionTextMatches('x {{ a }} y z', [later, short]).map(match => match.mention.type))
      .toEqual(['short'])
  })
})
