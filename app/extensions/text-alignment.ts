import { Extension } from '@tiptap/vue-3'
import Heading from '@tiptap/extension-heading'
import Paragraph from '@tiptap/extension-paragraph'
import { TextAlign } from '@tiptap/extension-text-align'
import type { TextAlignOptions } from '@tiptap/extension-text-align'

/** `{align:center}` at the start of a paragraph or heading: markdown has no syntax for alignment */
export const TEXT_ALIGN_MARKER_RE = /^\{align:(left|center|right|justify)\}/

const MARKER_TOKEN = 'textAlignMarker'

/** The alignment marker a block starts with, and its token without it */
export function alignmentOf(token: { tokens?: Array<{ type: string, align?: string }> }) {
  const first = token.tokens?.[0]

  return first?.type === MARKER_TOKEN
    ? {
        align: first.align,
        rest: {
          ...token,
          tokens: token.tokens!.slice(1),
        },
      }
    : { align: undefined, rest: token }
}

// Reads the marker; it only means something as the first thing of a block, where the blocks below take it
const TextAlignMarker = Extension.create({
  name: MARKER_TOKEN,
  markdownTokenName: MARKER_TOKEN,

  markdownTokenizer: {
    name: MARKER_TOKEN,
    level: 'inline',
    start: (src: string) => src.indexOf('{align:'),
    tokenize(src: string) {
      const match = TEXT_ALIGN_MARKER_RE.exec(src)

      if (!match) {
        return undefined
      }

      return { type: MARKER_TOKEN, raw: match[0], align: match[1] }
    },
  },

  // Anywhere else it is plain text
  parseMarkdown: (token: any) => ({ type: 'text', text: token.raw }),
})

// The stock markdown handlers (plain functions, they use no `this`)
type IMarkdownHandlers = {
  parseMarkdown?: (token: any, helpers: any) => any
  renderMarkdown?: (node: any, helpers: any, ctx: any) => string
}

const paragraphMarkdown = Paragraph.config as IMarkdownHandlers
const headingMarkdown = Heading.config as IMarkdownHandlers

const AlignableParagraph = Paragraph.extend({
  parseMarkdown(token: any, helpers: any) {
    const { align, rest } = alignmentOf(token)
    const node = paragraphMarkdown.parseMarkdown?.(rest, helpers)

    return align && node && !Array.isArray(node)
      ? {
          ...node,
          attrs: { ...node.attrs, textAlign: align },
        }
      : node
  },

  renderMarkdown(node: any, helpers: any, ctx: any) {
    const markdown = paragraphMarkdown.renderMarkdown?.(node, helpers, ctx) ?? ''
    const align = node.attrs?.textAlign

    return align && align !== 'left' && markdown
      ? `{align:${align}}${markdown}`
      : markdown
  },
})

const AlignableHeading = Heading.extend({
  parseMarkdown(token: any, helpers: any) {
    const { align, rest } = alignmentOf(token)
    const node = headingMarkdown.parseMarkdown?.(rest, helpers)

    return align && node && !Array.isArray(node)
      ? {
          ...node,
          attrs: { ...node.attrs, textAlign: align },
        }
      : node
  },

  renderMarkdown(node: any, helpers: any, ctx: any) {
    const markdown = headingMarkdown.renderMarkdown?.(node, helpers, ctx) ?? ''
    const align = node.attrs?.textAlign

    return align && align !== 'left' && markdown
      ? markdown.replace(/^(#+ )/, `$1{align:${align}}`)
      : markdown
  },
})

/** Paragraphs and headings whose alignment survives markdown; `starterKit()` leaves both out */
export function alignableBlocks() {
  return [TextAlignMarker, AlignableParagraph, AlignableHeading]
}

export function textAlignment(options?: TextAlignOptions) {
  return TextAlign.configure({
    types: ['heading', 'paragraph'],

    ...options,
  })
}
