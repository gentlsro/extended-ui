import type { MarkedOptions, TokenizerAndRendererExtension } from 'marked'
import { Marked } from 'marked'

/**
 * Regexes mirror `libs/Wysiwyg/app/extensions/text-style.ts` (Tiptap markdown tokenizers).
 * If you change one, update the other.
 */
const COLOR_WRAPPER_RE = /^\{color:([^}]+)\}([\s\S]*?)\{\/color\}/
const FONT_SIZE_WRAPPER_RE = /^\{fs:([^}]+)\}([\s\S]*?)\{\/fs\}/
const LINE_HEIGHT_WRAPPER_RE = /^\{lh:([^}]+)\}([\s\S]*?)\{\/lh\}/

function escapeHtmlAttribute(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

/**
 * Marked inline extensions for Wysiwyg markdown flavor (`{color:…}{/color}`, `{fs:…}{/fs}`, `{lh:…}{/lh}`).
 * Export for tests or custom `Marked` instances.
 */
export const wysiwygMarkdownExtensions: TokenizerAndRendererExtension[] = [
  {
    name: 'wysiwygFontSize',
    level: 'inline',
    start: src => src.indexOf('{fs:'),
    childTokens: ['tokens'],
    tokenizer(src) {
      const match = FONT_SIZE_WRAPPER_RE.exec(src)
      if (!match) {
        return undefined
      }

      return {
        type: 'wysiwygFontSize',
        raw: match[0],
        fontSize: match[1],
        tokens: this.lexer.inlineTokens(match[2] ?? ''),
      }
    },
    renderer(token) {
      const inner = this.parser.parseInline(token.tokens ?? [])
      const fontSize = escapeHtmlAttribute(String(token.fontSize ?? ''))

      return `<span style="font-size: ${fontSize}">${inner}</span>`
    },
  },
  {
    name: 'wysiwygLineHeight',
    level: 'inline',
    start: src => src.indexOf('{lh:'),
    childTokens: ['tokens'],
    tokenizer(src) {
      const match = LINE_HEIGHT_WRAPPER_RE.exec(src)
      if (!match) {
        return undefined
      }

      return {
        type: 'wysiwygLineHeight',
        raw: match[0],
        lineHeight: match[1],
        tokens: this.lexer.inlineTokens(match[2] ?? ''),
      }
    },
    renderer(token) {
      const inner = this.parser.parseInline(token.tokens ?? [])
      const lh = escapeHtmlAttribute(String(token.lineHeight ?? ''))

      return `<span style="line-height: ${lh}">${inner}</span>`
    },
  },
  {
    name: 'wysiwygTextColor',
    level: 'inline',
    start: src => src.indexOf('{color:'),
    childTokens: ['tokens'],
    tokenizer(src) {
      const match = COLOR_WRAPPER_RE.exec(src)
      if (!match) {
        return undefined
      }

      return {
        type: 'wysiwygTextColor',
        raw: match[0],
        color: match[1],
        tokens: this.lexer.inlineTokens(match[2] ?? ''),
      }
    },
    renderer(token) {
      const inner = this.parser.parseInline(token.tokens ?? [])
      const color = escapeHtmlAttribute(String(token.color ?? ''))

      return `<span style="color: ${color}">${inner}</span>`
    },
  },
]

/** `walkTokens` on `MarkedOptions` is wider than `Marked`/`MarkedExtension` accepts (array return). */
export type WysiwygMarkdownToHtmlOptions = Omit<
  MarkedOptions,
  'async' | 'extensions' | 'walkTokens'
>

let cachedMarked: Marked | undefined

function getWysiwygMarked(options?: WysiwygMarkdownToHtmlOptions): Marked {
  if (!options && cachedMarked) {
    return cachedMarked
  }

  const instance = new Marked({
    gfm: true,
    ...options,
    extensions: wysiwygMarkdownExtensions,
  })

  if (!options) {
    cachedMarked = instance
  }

  return instance
}

/**
 * Convert Wysiwyg markdown (including `{color:…}{/color}`, `{fs:…}{/fs}`, and `{lh:…}{/lh}`) to HTML via `marked`.
 * Raw HTML in the source (e.g. mentions, custom images) is passed through like default marked behavior.
 *
 * Output is not sanitized; use DOMPurify or similar if the markdown is untrusted.
 */
export function wysiwygMarkdownToHtml(
  markdown: string,
  options?: WysiwygMarkdownToHtmlOptions,
): string {
  return getWysiwygMarked(options).parse(markdown) as string
}
