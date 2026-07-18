import { wysiwygMarkdownToHtml } from './wysiwyg-markdown-to-html'

const BLOCK_CLOSE_TAGS = /<\s*\/\s*(p|div|h[1-6]|li|tr|table)\s*>/gi
const BR_TAG = /<\s*br\s*\/?>/gi
const HTML_TAG = /<[^>]+>/g

function decodeBasicHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#39;/g, '\'')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/**
 * Convert Wysiwyg markdown to a single line of plain text (for charts, summaries, search snippets).
 * Styling tokens like `{color:…}{/color}` become their inner text only.
 */
export function wysiwygMarkdownToPlainText(markdown: string): string {
  if (!markdown?.trim()) {
    return ''
  }

  let html = wysiwygMarkdownToHtml(markdown)
  html = html.replace(BR_TAG, '\n').replace(BLOCK_CLOSE_TAGS, '\n')
  const stripped = html.replace(HTML_TAG, '')
  const decoded = decodeBasicHtmlEntities(stripped)

  return decoded.replace(/\s+/g, ' ').trim()
}

/** Short labels for pie legends and dense axes; avoids unreadable slices. */
export function truncatePlainTextForChartLabel(text: string, maxChars = 52): string {
  const t = text.trim()

  if (t.length <= maxChars) {
    return t
  }

  const cut = t.slice(0, maxChars - 1).trimEnd()

  return cut.length ? `${cut}…` : '…'
}
