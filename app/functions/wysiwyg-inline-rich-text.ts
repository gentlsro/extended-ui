import type { JSONContent } from '@tiptap/core'

// Types
import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

// Functions
import { getWysiwygMentionStoredText, wysiwygMentionTextToInlineContent } from './wysiwyg-mention-text'

/**
 * Conversion between the stored value of the `inlineRich` preset and editor content. The value is plain text with
 * inline HTML formatting (`<strong>`, `<em>`, `<u>`, `<s>`, `<span style>` with the `INLINE_RICH_TEXT_STYLES`), `\n` line breaks and mentions in their
 * text form, e.g. `Hi <strong>{{ user.value.name }}</strong>`. Kept free of auto-imports and DOM so it runs in plain Node.
 */

type IMark = { type: string, attrs?: Record<string, any> }

/** The text style properties the preset edits, in the order they are written */
export const INLINE_RICH_TEXT_STYLES = [
  { attr: 'color', property: 'color' },
  { attr: 'fontSize', property: 'font-size' },
  { attr: 'fontFamily', property: 'font-family' },
  { attr: 'letterSpacing', property: 'letter-spacing' },
  { attr: 'lineHeight', property: 'line-height' },
  { attr: 'backgroundColor', property: 'background-color' },
  { attr: 'fontWeight', property: 'font-weight' },
  { attr: 'textTransform', property: 'text-transform' },
  // (border, radius and padding per side, as blocks store them, so the same box model rows edit them)
  { attr: 'borderTopWidth', property: 'border-top-width' },
  { attr: 'borderRightWidth', property: 'border-right-width' },
  { attr: 'borderBottomWidth', property: 'border-bottom-width' },
  { attr: 'borderLeftWidth', property: 'border-left-width' },
  { attr: 'borderStyle', property: 'border-style' },
  { attr: 'borderColor', property: 'border-color' },
  { attr: 'borderTopLeftRadius', property: 'border-top-left-radius' },
  { attr: 'borderTopRightRadius', property: 'border-top-right-radius' },
  { attr: 'borderBottomRightRadius', property: 'border-bottom-right-radius' },
  { attr: 'borderBottomLeftRadius', property: 'border-bottom-left-radius' },
  { attr: 'paddingTop', property: 'padding-top' },
  { attr: 'paddingRight', property: 'padding-right' },
  { attr: 'paddingBottom', property: 'padding-bottom' },
  { attr: 'paddingLeft', property: 'padding-left' },
] as const

const MARK_BY_TAG: Record<string, string> = {
  strong: 'bold',
  b: 'bold',
  em: 'italic',
  i: 'italic',
  u: 'underline',
  s: 'strike',
  strike: 'strike',
  del: 'strike',
}

/** Marks from the outside in, as they are written */
const MARK_ORDER = ['textStyle', 'bold', 'italic', 'underline', 'strike']
const TAG_BY_MARK: Record<string, string> = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' }

// A tag (with quoted or bare attributes), a comment, or a doctype/processing instruction
const MARKUP = /<(\/?)([a-z][a-z\d]*)((?:\s+[a-z][\w-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*(\/?)>|<!--[\s\S]*?-->|<[!?][^>]*>/gi
const ATTRIBUTE = /([a-z][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>=`]+)))?/gi
const ENTITY = /&(?:([a-z][a-z\d]*)|#(\d+)|#x([\da-f]+));/gi
const NAMED_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' }

type IToken
  = | { kind: 'text', text: string }
    | { kind: 'open', tag: string, attrs: Record<string, string>, selfClosing: boolean }
    | { kind: 'close', tag: string }
    | { kind: 'other' }

function decodeEntities(text: string) {
  return text.replace(ENTITY, (entity, name?: string, decimal?: string, hex?: string) => {
    if (name) {
      return NAMED_ENTITIES[name.toLowerCase()] ?? entity
    }

    const codePoint = Number.parseInt(decimal ?? hex!, decimal ? 10 : 16)

    return codePoint > 0 && codePoint <= 0x10FFFF ? String.fromCodePoint(codePoint) : entity
  })
}

function tokenize(html: string): IToken[] {
  const tokens: IToken[] = []
  let cursor = 0

  for (const match of html.matchAll(MARKUP)) {
    if (match.index > cursor) {
      tokens.push({ kind: 'text', text: decodeEntities(html.slice(cursor, match.index)) })
    }

    cursor = match.index + match[0].length
    const [, closing, tag, attributes = '', selfClosing] = match

    if (!tag) {
      tokens.push({ kind: 'other' })
    } else if (closing) {
      tokens.push({ kind: 'close', tag: tag.toLowerCase() })
    } else {
      const attrs: Record<string, string> = {}

      for (const [, name, double, single, bare] of attributes.matchAll(ATTRIBUTE)) {
        attrs[name!.toLowerCase()] = decodeEntities(double ?? single ?? bare ?? '')
      }

      tokens.push({ kind: 'open', tag: tag.toLowerCase(), attrs, selfClosing: !!selfClosing })
    }
  }

  if (cursor < html.length) {
    tokens.push({ kind: 'text', text: decodeEntities(html.slice(cursor)) })
  }

  return tokens
}

/** The text style of a `style` attribute; `undefined` when it has a property the preset does not edit */
function parseTextStyle(style: string): Record<string, string> | undefined {
  const attrs: Record<string, string> = {}

  for (const declaration of style.split(';')) {
    if (!declaration.trim()) {
      continue
    }

    const colonIndex = declaration.indexOf(':')
    const property = declaration.slice(0, colonIndex).trim().toLowerCase()
    const value = declaration.slice(colonIndex + 1).trim()
    const textStyle = INLINE_RICH_TEXT_STYLES.find(textStyle => textStyle.property === property)

    if (colonIndex < 1 || !textStyle || !value) {
      return undefined
    }

    attrs[textStyle.attr] = value
  }

  return attrs
}

/** The mark of an opening tag; `undefined` for markup the preset cannot hold */
function getTagMark(token: Extract<IToken, { kind: 'open' }>): IMark | undefined {
  const attrNames = Object.keys(token.attrs)
  const markType = MARK_BY_TAG[token.tag]

  if (markType) {
    return attrNames.length ? undefined : { type: markType }
  }

  if (token.tag === 'span' && attrNames.length === 1 && attrNames[0] === 'style') {
    const attrs = parseTextStyle(token.attrs.style!)

    return attrs ? { type: 'textStyle', attrs } : undefined
  }
}

function isLineBreak(token: IToken) {
  return token.kind === 'open' && token.tag === 'br' && !Object.keys(token.attrs).length
}

/**
 * Whether the preset can edit a value without losing markup: only its tags, a `span` with its text styles, and `<br>`
 */
export function isInlineRichText(value: string): boolean {
  return tokenize(value).every(token => {
    if (token.kind === 'close') {
      return token.tag in MARK_BY_TAG || token.tag === 'span'
    }

    if (token.kind === 'open') {
      return isLineBreak(token) || (!token.selfClosing && !!getTagMark(token))
    }

    return token.kind === 'text'
  })
}

/**
 * Editor document (one paragraph) for a stored value. Markup the preset cannot hold is dropped (check with
 * `isInlineRichText` first); unclosed tags end with the value.
 */
export function inlineRichTextToContent(value: string, mentions: IWysiwygMention[]): JSONContent {
  const content: JSONContent[] = []
  const open: Array<{ tag: string, mark?: IMark }> = []

  function getMarks() {
    return open.flatMap(entry => entry.mark ? [entry.mark] : [])
  }

  for (const token of tokenize(value)) {
    if (token.kind === 'text') {
      const marks = getMarks()

      content.push(...wysiwygMentionTextToInlineContent(token.text, mentions).map(node => {
        return marks.length ? { ...node, marks } : node
      }))
    } else if (token.kind === 'open' && isLineBreak(token)) {
      const marks = getMarks()

      content.push({ type: 'hardBreak', ...(marks.length && { marks }) })
    } else if (token.kind === 'open' && !token.selfClosing) {
      open.push({ tag: token.tag, mark: getTagMark(token) })
    } else if (token.kind === 'close') {
      // Closes the innermost tag of that name with the tags inside it; a stray closing tag is ignored
      const index = open.findLastIndex(entry => entry.tag === token.tag)

      if (index >= 0) {
        open.splice(index)
      }
    }
  }

  return {
    type: 'doc',
    content: [content.length ? { type: 'paragraph', content } : { type: 'paragraph' }],
  }
}

function escapeText(text: string) {
  return text
    // An `&` that would read as an entity
    .replace(/&(?=(?:[a-z][a-z\d]*|#\d+|#x[\da-f]+);)/gi, '&amp;')
    // A `<` that would read as markup
    .replace(/<(?=[a-z/!?])/gi, '&lt;')
    .replace(/\xA0/g, '&nbsp;')
}

function escapeAttribute(value: string) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
}

/** The written mark: the tag to open, keyed so that equal marks compare equal; `undefined` for a style without values */
function writeMark(mark: IMark): { key: string, open: string, close: string } | undefined {
  if (mark.type === 'textStyle') {
    const style = INLINE_RICH_TEXT_STYLES
      .filter(({ attr }) => mark.attrs?.[attr])
      .map(({ attr, property }) => `${property}: ${mark.attrs![attr]}`)
      .join('; ')

    return style ? { key: style, open: `<span style="${escapeAttribute(style)}">`, close: '</span>' } : undefined
  }

  const tag = TAG_BY_MARK[mark.type]

  return tag ? { key: mark.type, open: `<${tag}>`, close: `</${tag}>` } : undefined
}

function getNodeText(node: JSONContent, mentions: IWysiwygMention[]) {
  switch (node.type) {
    case 'text':
      return escapeText(node.text ?? '')
    case 'hardBreak':
      return '\n'
    case 'mention':
      return getWysiwygMentionStoredText(node.attrs ?? {}, mentions) ?? escapeText(String(node.attrs?.label ?? node.attrs?.id ?? ''))
    default:
      return ''
  }
}

/**
 * Stored value for an editor document: formatting as inline HTML, line breaks as `\n`, mentions in their text form.
 * Marks are written in one order and runs with the same marks share their tags, so equal content is one value.
 */
export function inlineRichContentToText(content: JSONContent, mentions: IWysiwygMention[]): string {
  const nodes = (content.type === 'doc' ? content.content ?? [] : [content]).flatMap((block, idx) => {
    // (paragraphs from outside the preset are joined with newlines)
    return [...(idx > 0 ? [{ type: 'hardBreak' }] : []), ...(block.content ?? [])]
  })

  const open: Array<NonNullable<ReturnType<typeof writeMark>>> = []
  let text = ''

  for (const node of nodes) {
    const marks = [...(node.marks ?? [])]
      .sort((a, b) => MARK_ORDER.indexOf(a.type) - MARK_ORDER.indexOf(b.type))
      .flatMap(mark => writeMark(mark) ?? [])

    let shared = 0

    while (shared < open.length && shared < marks.length && open[shared]!.key === marks[shared]!.key) {
      shared++
    }

    while (open.length > shared) {
      text += open.pop()!.close
    }

    for (const mark of marks.slice(shared)) {
      text += mark.open
      open.push(mark)
    }

    text += getNodeText(node, mentions)
  }

  while (open.length) {
    text += open.pop()!.close
  }

  return text
}

/**
 * The value as the preset saves it: what an unedited editor emits, to tell an edit from a different spelling of the
 * same content (`&amp;` for `&`, `<b>` for `<strong>`)
 */
export function canonicalizeInlineRichText(value: string, mentions: IWysiwygMention[]) {
  return inlineRichContentToText(inlineRichTextToContent(value, mentions), mentions)
}
