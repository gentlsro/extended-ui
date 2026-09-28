import { Extension, Node } from '@tiptap/core'
import { StarterKit } from '@tiptap/starter-kit'

/**
 * Extensions of the `inline` preset: one paragraph of text with line breaks
 */
export function inlinePreset(payload: {
  singleLine?: boolean
  isMentionActive: () => boolean
}) {
  const { singleLine, isMentionActive } = payload

  return [
    Node.create({
      name: 'doc',
      topNode: true,
      content: 'paragraph',
    }),

    StarterKit.configure({
      blockquote: false,
      bold: false,
      bulletList: false,
      code: false,
      codeBlock: false,
      document: false,
      dropcursor: false,
      gapcursor: false,
      heading: false,
      horizontalRule: false,
      italic: false,
      link: false,
      listItem: false,
      listKeymap: false,
      orderedList: false,
      strike: false,
      trailingNode: false,
      underline: false,
    }),

    // Runs before the core keymap, which would try to split the only paragraph
    Extension.create({
      name: 'inlinePresetKeymap',
      priority: 101,

      addKeyboardShortcuts() {
        return {
          'Enter': () => {
            // The mention picker handles Enter itself
            if (isMentionActive()) {
              return false
            }

            return singleLine ? true : this.editor.commands.setHardBreak()
          },
          // Single-line: no new line breaks (stored ones still load, see `normalizeInlinePastedText` for pasting)
          'Shift-Enter': () => !!singleLine,
          'Mod-Enter': () => !!singleLine,
        }
      },
    }),
  ]
}
