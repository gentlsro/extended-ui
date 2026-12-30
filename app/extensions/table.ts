import { Table, TableKit } from '@tiptap/extension-table'

/**
 * Tables. Without them the editor drops every table of the content it opens, and the next save removes it. A cell's
 * `|` is escaped in Markdown: it would start another cell when the content is read again
 */
export function table() {
  return [
    TableKit.configure({ table: false }),
    Table.extend({
      renderMarkdown(node, helpers, ctx) {
        return Table.config.renderMarkdown!(node, {
          ...helpers,
          renderChildren: (...args) => helpers.renderChildren(...args).replace(/\|/g, '\\|'),
        }, ctx)
      },
    }).configure({ renderWrapper: true }),
  ]
}
