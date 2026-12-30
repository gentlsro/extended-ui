import type { JSONContent } from '@tiptap/core'
import { Table, TableKit } from '@tiptap/extension-table'

import { alignmentOf } from './text-alignment'

/**
 * Tables. Without them the editor drops every table of the content it opens, and the next save removes it. A cell's
 * `|` is escaped in Markdown: it would start another cell when the content is read again
 */
export function table() {
  return [
    TableKit.configure({ table: false }),
    Table.extend({
      // A cell's text does not pass through the paragraph, which reads its alignment elsewhere
      parseMarkdown(token, helpers) {
        const alignments: Array<string | undefined> = []
        const withoutAlignment = (cell: any) => {
          const { align, rest } = alignmentOf(cell)
          alignments.push(align)

          return rest
        }
        const node = Table.config.parseMarkdown!({
          ...token,
          header: token.header?.map(withoutAlignment),
          rows: token.rows?.map((row: any[]) => row.map(withoutAlignment)),
        }, helpers) as JSONContent
        const cells = node.content?.flatMap(row => row.content ?? []) ?? []

        cells.forEach((cell, idx) => {
          const paragraph = cell.content?.[0]

          if (paragraph && alignments[idx]) {
            paragraph.attrs = { ...paragraph.attrs, textAlign: alignments[idx] }
          }
        })

        return node
      },

      renderMarkdown(node, helpers, ctx) {
        return Table.config.renderMarkdown!(node, {
          ...helpers,
          renderChildren: (...args) => helpers.renderChildren(...args).replace(/\|/g, '\\|'),
        }, ctx)
      },
    }).configure({ renderWrapper: true }),
  ]
}
