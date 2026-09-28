import type { JSONContent } from '@tiptap/core'

// Types
import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

/**
 * Conversion between plain text with stored mentions (e.g. `Hi {{ user.value.name }}`) and
 * editor content. Kept free of auto-imports and DOM so it runs in plain Node.
 */

export type IWysiwygMentionTextMatch = {
  from: number
  to: number
  source: string
  mention: IWysiwygMention
  attrs: { id: string | number, label: string }
}

export type IWysiwygMentionNodeAttrs = {
  id?: string | number | null
  label?: string | null
  mentionType?: string | null
  source?: string | null
}

/**
 * Non-overlapping matches of every mention type that has a `text` config.
 * Earliest start wins; for equal starts, the mention listed first wins.
 */
export function findWysiwygMentionTextMatches(
  text: string,
  mentions: IWysiwygMention[],
): IWysiwygMentionTextMatch[] {
  const candidates: Array<IWysiwygMentionTextMatch & { order: number }> = []

  mentions.forEach((mention, order) => {
    if (!mention.text) {
      return
    }

    const { pattern, parse } = mention.text
    // A fresh global regex: no shared `lastIndex`, and `exec` advances even without the `g` flag
    const regex = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)

    for (let match = regex.exec(text); match; match = regex.exec(text)) {
      if (!match[0]) {
        regex.lastIndex++
        continue
      }

      const attrs = parse(match)

      if (!attrs) {
        continue
      }

      candidates.push({
        from: match.index,
        to: match.index + match[0].length,
        source: match[0],
        mention,
        attrs: { id: attrs.id, label: attrs.label ?? String(attrs.id) },
        order,
      })
    }
  })

  candidates.sort((a, b) => a.from - b.from || a.order - b.order)

  const matches: IWysiwygMentionTextMatch[] = []
  let lastTo = 0

  candidates.forEach(({ order: _, ...candidate }) => {
    if (candidate.from >= lastTo) {
      matches.push(candidate)
      lastTo = candidate.to
    }
  })

  return matches
}

export function createWysiwygMentionNode(match: IWysiwygMentionTextMatch): JSONContent {
  return {
    type: 'mention',
    attrs: {
      id: match.attrs.id,
      label: match.attrs.label,
      mentionType: match.mention.type,
      source: match.source,
    },
  }
}

function textToInlineNodes(text: string): JSONContent[] {
  return text.split('\n').flatMap((line, idx) => {
    return [
      ...(idx > 0 ? [{ type: 'hardBreak' }] : []),
      ...(line ? [{ type: 'text', text: line }] : []),
    ]
  })
}

/**
 * Inline nodes for a piece of text: mentions for matches, hard breaks for newlines
 */
export function wysiwygMentionTextToInlineContent(
  text: string,
  mentions: IWysiwygMention[],
): JSONContent[] {
  const nodes: JSONContent[] = []
  let cursor = 0

  findWysiwygMentionTextMatches(text, mentions).forEach(match => {
    nodes.push(...textToInlineNodes(text.slice(cursor, match.from)))
    nodes.push(createWysiwygMentionNode(match))
    cursor = match.to
  })

  nodes.push(...textToInlineNodes(text.slice(cursor)))

  return nodes
}

/**
 * Editor document (one paragraph) for stored text
 */
export function wysiwygMentionTextToContent(
  text: string,
  mentions: IWysiwygMention[],
): JSONContent {
  const content = wysiwygMentionTextToInlineContent(text, mentions)

  return {
    type: 'doc',
    content: [content.length ? { type: 'paragraph', content } : { type: 'paragraph' }],
  }
}

/**
 * Plain text pasted into an inline editor: newlines only, and for a single-line editor every
 * run of line breaks becomes one space (none at the ends)
 */
export function normalizeInlinePastedText(text: string, options: { singleLine?: boolean }) {
  const normalized = text.replace(/\r\n?/g, '\n')

  if (!options.singleLine) {
    return normalized
  }

  return normalized
    .replace(/^\n+|\n+$/g, '')
    .replace(/\n+/g, ' ')
}

/**
 * Stored text of a mention: its original source, the mention type's serialized form, or its label
 */
function getWysiwygMentionNodeText(
  attrs: IWysiwygMentionNodeAttrs,
  mentions: IWysiwygMention[],
): string {
  if (attrs.source) {
    return attrs.source
  }

  const id = attrs.id ?? ''
  const label = attrs.label ?? String(id)
  const mention = mentions.find(mention => mention.type === attrs.mentionType)

  return mention?.text
    ? mention.text.serialize({ id, label })
    : label
}

/**
 * Stored text of a mention whose type has a `text` config or that was parsed from text;
 * `undefined` for other mentions
 */
export function getWysiwygMentionStoredText(
  attrs: IWysiwygMentionNodeAttrs,
  mentions: IWysiwygMention[],
): string | undefined {
  const mention = mentions.find(mention => mention.type === attrs.mentionType)

  if (!mention?.text && !attrs.source) {
    return
  }

  return getWysiwygMentionNodeText(attrs, mentions)
}

function inlineContentToText(content: JSONContent, mentions: IWysiwygMention[]): string {
  if (content.type === 'text') {
    return content.text ?? ''
  }

  if (content.type === 'hardBreak') {
    return '\n'
  }

  if (content.type === 'mention') {
    return getWysiwygMentionNodeText(content.attrs ?? {}, mentions)
  }

  return (content.content ?? []).map(child => inlineContentToText(child, mentions)).join('')
}

/**
 * Stored text for an editor document; paragraphs are joined with newlines
 */
export function wysiwygContentToMentionText(
  content: JSONContent,
  mentions: IWysiwygMention[],
): string {
  if (content.type !== 'doc') {
    return inlineContentToText(content, mentions)
  }

  return (content.content ?? [])
    .map(block => inlineContentToText(block, mentions))
    .join('\n')
}
