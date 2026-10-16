import type { JSONContent } from '@tiptap/core'
import { describe, expect, it } from 'vite-plus/test'

import type { IWysiwygMention } from '../app/types/wysiwyg-mention.type'
import {
  findWysiwygMentionTextMatches,
  normalizeInlinePastedText,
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

function roundTrip(text: string, mentions: IWysiwygMention[] = [mustache]) {
  return wysiwygContentToMentionText(wysiwygMentionTextToContent(text, mentions), mentions)
}

function collectNodes(content: JSONContent, nodes: JSONContent[] = []) {
  nodes.push(content)
  content.content?.forEach(child => collectNodes(child, nodes))

  return nodes
}

function mentionNodes(content: JSONContent) {
  return collectNodes(content).filter(node => node.type === 'mention')
}

describe('wysiwyg mention text round trip', () => {
  it.each([
    '',
    'plain',
    '  two  spaces\ttab  ',
    'a\nb',
    '\n\nleading newlines',
    'trailing newlines\n\n',
    '{{a}}',
    '{{ user.value.firstName }} is the boss',
    '{{a}}{{b}}',
    '{{ a\n}}',
    'unclosed {{ a',
    '{{ a {{ b }}',
    '<strong>x</strong> {{ y }}',
    'price $& $1 {{ p }} $$',
    '{{ $t(\'general.day\', { count: 1 }) }}',
    'emoji 👋 {{ x }} ✓',
    'info@company.com',
  ])('keeps %j identical', text => {
    expect(roundTrip(text)).toBe(text)
  })

  it('keeps text identical when no mention has a text config', () => {
    const { text: _, ...withoutText } = mustache

    expect(roundTrip('{{ a }}\nb', [withoutText])).toBe('{{ a }}\nb')
    expect(mentionNodes(wysiwygMentionTextToContent('{{ a }}', [withoutText]))).toHaveLength(0)
  })
})

describe('wysiwyg mention text to content', () => {
  it('turns a matched pattern into a mention that keeps its original source', () => {
    const [mention] = mentionNodes(wysiwygMentionTextToContent('Hi {{a}}!', [mustache]))

    expect(mention?.attrs).toMatchObject({
      id: 'a',
      label: 'a',
      mentionType: 'reference',
      source: '{{a}}',
    })
  })

  it('keeps a match as text when the mention type rejects it', () => {
    const content = wysiwygMentionTextToContent('{{ a {{ b }}', [mustache])

    expect(mentionNodes(content)).toHaveLength(0)
  })

  it('maps newlines to hard breaks and never creates empty text nodes', () => {
    const content = wysiwygMentionTextToContent('\na\n\n{{ b }}\n', [mustache])
    const nodes = collectNodes(content)

    expect(nodes.filter(node => node.type === 'hardBreak')).toHaveLength(4)
    expect(nodes.filter(node => node.type === 'text' && !node.text)).toHaveLength(0)
  })

  it('keeps a newline inside a mention source instead of splitting it', () => {
    const content = wysiwygMentionTextToContent('{{ a\n}}', [mustache])

    expect(collectNodes(content).filter(node => node.type === 'hardBreak')).toHaveLength(0)
    expect(mentionNodes(content)).toHaveLength(1)
  })

  it('creates a single empty paragraph for empty text', () => {
    expect(wysiwygMentionTextToContent('', [mustache])).toEqual({
      type: 'doc',
      content: [{ type: 'paragraph' }],
    })
  })
})

describe('wysiwyg mention text matches', () => {
  it('finds every match when the pattern has no global flag', () => {
    const single: IWysiwygMention = {
      ...mustache,
      text: { ...mustache.text!, pattern: /\{\{([\s\S]+?)\}\}/ },
    }

    expect(findWysiwygMentionTextMatches('{{ a }} {{ b }}', [single])).toHaveLength(2)
  })

  it('returns the same matches when called repeatedly with a shared global regex', () => {
    const first = findWysiwygMentionTextMatches('{{ a }} {{ b }}', [mustache])
    const second = findWysiwygMentionTextMatches('{{ a }} {{ b }}', [mustache])

    expect(second).toEqual(first)
    expect(second).toHaveLength(2)
  })

  it('ignores empty matches without hanging', () => {
    const empty: IWysiwygMention = {
      ...mustache,
      type: 'empty',
      text: { ...mustache.text!, pattern: /x*/g, parse: () => ({ id: 'x' }) },
    }

    expect(findWysiwygMentionTextMatches('abc x', [empty]).map(match => match.source)).toEqual(['x'])
  })

  it('resolves overlaps by earliest start, then by mention order', () => {
    const create = (type: string, pattern: RegExp): IWysiwygMention => ({
      ...mustache,
      type,
      text: { ...mustache.text!, pattern, parse: () => ({ id: type }) },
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

describe('inline pasted text', () => {
  it('normalizes Windows and old Mac line endings to newlines', () => {
    expect(normalizeInlinePastedText('a\r\nb\rc', {})).toBe('a\nb\nc')
  })

  it('turns every run of line breaks into one space for single-line editors', () => {
    expect(normalizeInlinePastedText('a\r\n\r\nb\nc', { singleLine: true })).toBe('a b c')
  })

  it('drops line breaks at the ends for single-line editors instead of adding spaces', () => {
    expect(normalizeInlinePastedText('\n a \n', { singleLine: true })).toBe(' a ')
  })

  it('keeps tabs and repeated spaces as they are', () => {
    expect(normalizeInlinePastedText('a\t  b', { singleLine: true })).toBe('a\t  b')
  })
})

describe('wysiwyg content to mention text', () => {
  function doc(...inline: JSONContent[]): JSONContent {
    return { type: 'doc', content: [{ type: 'paragraph', content: inline }] }
  }

  it('serializes a picked mention without source through its mention type', () => {
    const content = doc(
      { type: 'text', text: 'Hi ' },
      { type: 'mention', attrs: { id: 'user.value.name', label: 'user.name', mentionType: 'reference' } },
    )

    expect(wysiwygContentToMentionText(content, [mustache])).toBe('Hi {{ user.value.name }}')
  })

  it('keeps the source of a mention whose type is no longer configured', () => {
    const content = doc({ type: 'mention', attrs: { id: 'a', mentionType: 'gone', source: '{{a}}' } })

    expect(wysiwygContentToMentionText(content, [mustache])).toBe('{{a}}')
  })

  it('falls back to label, then id, when a mention has neither source nor text config', () => {
    expect(wysiwygContentToMentionText(
      doc({ type: 'mention', attrs: { id: 'a', label: 'Ada', mentionType: 'gone' } }),
      [mustache],
    )).toBe('Ada')
    expect(wysiwygContentToMentionText(
      doc({ type: 'mention', attrs: { id: 'a', mentionType: 'gone' } }),
      [mustache],
    )).toBe('a')
  })

  it('keeps the typed trigger and search of an open pre-mention', () => {
    const content = doc(
      { type: 'text', text: 'Hi ' },
      { type: 'pre-mention-span', attrs: { id: 'x' }, content: [{ type: 'text', text: '@us' }] },
    )

    expect(wysiwygContentToMentionText(content, [mustache])).toBe('Hi @us')
  })

  it('joins paragraphs with newlines', () => {
    const content: JSONContent = {
      type: 'doc',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
        { type: 'paragraph' },
        { type: 'paragraph', content: [{ type: 'text', text: 'b' }] },
      ],
    }

    expect(wysiwygContentToMentionText(content, [mustache])).toBe('a\n\nb')
  })
})
