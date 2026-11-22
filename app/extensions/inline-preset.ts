import { Extension, Node } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import type { Editor } from '@tiptap/core'
import { StarterKit } from '@tiptap/starter-kit'

/**
 * Moves a caret over an adjacent atom (a mention) in one press, as over one character; by default the atom is first
 * selected on the way, and a key typed then replaces it
 */
function moveOverAtom(editor: Editor, direction: -1 | 1) {
  const { selection, doc } = editor.state

  if (!(selection instanceof TextSelection) || !selection.empty) {
    return false
  }

  const $pos = selection.$head
  const node = direction > 0 ? $pos.nodeAfter : $pos.nodeBefore

  // Text nodes are leaves, so atoms too
  if (!node?.isAtom || !node.isInline || node.isText) {
    return false
  }

  const pos = selection.head + direction * node.nodeSize

  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, pos)).scrollIntoView())

  return true
}

/**
 * Moves the caret to the start or end of the only line; the browser's own line movement stops at an atom on the edge
 */
function moveToLineEdge(editor: Editor, edge: 'start' | 'end', extend: boolean) {
  const { selection, doc } = editor.state
  const head = edge === 'start' ? 1 : doc.content.size - 1
  const anchor = extend ? selection.anchor : head

  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, anchor, head)).scrollIntoView())

  return true
}

/**
 * Extensions of the `inline` preset: one paragraph of text with line breaks; with `marks` (the `inlineRich` preset) also
 * bold, italic, underline and strike
 */
export function inlinePreset(payload: {
  singleLine?: boolean
  marks?: boolean
  isMentionActive: () => boolean
}) {
  const { singleLine, marks, isMentionActive } = payload

  return [
    Node.create({
      name: 'doc',
      topNode: true,
      content: 'paragraph',
    }),

    StarterKit.configure({
      // Single-line: its own line break below
      ...(singleLine && { hardBreak: false }),
      blockquote: false,
      ...(!marks && { bold: false }),
      bulletList: false,
      code: false,
      codeBlock: false,
      document: false,
      dropcursor: false,
      gapcursor: false,
      heading: false,
      horizontalRule: false,
      ...(!marks && { italic: false }),
      link: false,
      listItem: false,
      listKeymap: false,
      orderedList: false,
      ...(!marks && { strike: false }),
      trailingNode: false,
      ...(!marks && { underline: false }),
    }),

    // Single-line: a stored line break stays one (it is saved as `\n`) but shows as a mark in the line, so loading a
    // value with breaks does not make the field taller
    ...(singleLine
      ? [Node.create({
          name: 'hardBreak',
          inline: true,
          group: 'inline',
          selectable: false,
          atom: true,

          parseHTML() {
            return [{ tag: 'br' }]
          },

          // Stays a `br` for the clipboard and other editors; only the editor's view shows the mark
          renderHTML() {
            return ['br']
          },

          renderText() {
            return '\n'
          },

          addNodeView() {
            return () => {
              const dom = document.createElement('span')
              dom.className = 'wysiwyg-line-break'
              dom.contentEditable = 'false'
              dom.textContent = '↵'

              return { dom }
            }
          },
        })]
      : []),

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

          'ArrowLeft': () => moveOverAtom(this.editor, -1),
          'ArrowRight': () => moveOverAtom(this.editor, 1),

          // Single-line: the line is the whole text. Cmd+Arrow (macOS line movement), not `Mod`: Ctrl+Arrow moves by
          // word on other systems
          ...(singleLine && {
            'Home': () => moveToLineEdge(this.editor, 'start', false),
            'End': () => moveToLineEdge(this.editor, 'end', false),
            'Shift-Home': () => moveToLineEdge(this.editor, 'start', true),
            'Shift-End': () => moveToLineEdge(this.editor, 'end', true),
            'Meta-ArrowLeft': () => moveToLineEdge(this.editor, 'start', false),
            'Meta-ArrowRight': () => moveToLineEdge(this.editor, 'end', false),
            'Shift-Meta-ArrowLeft': () => moveToLineEdge(this.editor, 'start', true),
            'Shift-Meta-ArrowRight': () => moveToLineEdge(this.editor, 'end', true),
          }),
        }
      },
    }),
  ]
}
