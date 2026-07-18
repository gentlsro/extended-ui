import type { LinkOptions } from '@tiptap/extension-link'

import { WysiwygRichTextLink } from '../nodes/wysiwyg-rich-text-link'

/**
 * Link https://tiptap.dev/api/marks/link
 */
export function wysiwygLinkNode(
  options?: Partial<LinkOptions>,
) {
  return WysiwygRichTextLink
    .extend({
      addKeyboardShortcuts() {
        return {
          ArrowRight: ({ editor }) => {
            if (!editor.isActive('link')) {
              return false
            }

            const { from, to, $anchor } = editor.state.selection
            const transaction = editor.state.tr

            // Check if the cursor is at the end of the link
            if ($anchor && $anchor.nodeAfter && $anchor.nodeAfter.isText) {
              return false
            }

            transaction.removeMark(from, to, editor.schema.marks.link)

            if ($anchor) {
              // @ts-expect-error
              transaction.removeStoredMark(editor.schema.marks.link)
            }

            editor.view.dispatch(transaction)

            editor.chain().focus().insertContent(' ').run()

            return true
          },
        }
      },
    })
    .configure({
      openOnClick: false,
      protocols: ['ftp', 'mailto'],
      HTMLAttributes: {
        'class': 'link wysiwyg-link',
        'target': '_blank',
        'data-id': generateUUID(),
      },

      ...options,
    })
}
