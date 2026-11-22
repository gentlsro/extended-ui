import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

export type IInlineRichSelectionState = {
  /** CSS declarations shown over the selection, not applied: a hovered font, size, … */
  preview?: Record<string, string>

  /** The selection shows as an underline only (while a colour or font is chosen, so the text shows as it will be) */
  isQuiet: boolean
}

export const inlineRichSelectionKey = new PluginKey<IInlineRichSelectionState>('inlineRichSelection')

/**
 * The selection of the `inlineRich` preset, drawn by the editor itself: it stays visible while the focus is in the
 * formatting controls (the browser's own highlight goes with the focus), as a light tint with an underline, and it
 * carries the preview of a value before it is applied. Previews never change the document (no update, no history);
 * a new selection or an edit ends them.
 */
export function inlineRichSelection() {
  return Extension.create({
    name: 'inlineRichSelection',

    addProseMirrorPlugins() {
      return [new Plugin<IInlineRichSelectionState>({
        key: inlineRichSelectionKey,

        state: {
          init: () => ({ isQuiet: false }),
          apply: (tr, value) => {
            const meta = tr.getMeta(inlineRichSelectionKey) as Partial<IInlineRichSelectionState> | undefined

            if (meta) {
              return { ...value, ...meta }
            }

            return value.preview && (tr.docChanged || tr.selectionSet) ? { ...value, preview: undefined } : value
          },
        },

        props: {
          decorations: state => {
            const { from, to, empty } = state.selection

            if (empty) {
              return null
            }

            const { preview, isQuiet } = inlineRichSelectionKey.getState(state)!
            const style = preview
              ? Object.entries(preview).map(([property, value]) => `${property}: ${value}`).join('; ')
              : undefined

            return DecorationSet.create(state.doc, [Decoration.inline(from, to, {
              class: isQuiet ? 'wysiwyg-selection is-quiet' : 'wysiwyg-selection',
              ...(style && { style }),
            })])
          },
        },
      })]
    },
  })
}
