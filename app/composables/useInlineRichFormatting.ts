import type { Editor, JSONContent } from '@tiptap/core'

// Extensions
import { inlineRichSelectionKey } from '../extensions/inline-rich-selection'
import type { IInlineRichSelectionState } from '../extensions/inline-rich-selection'

// Functions
import { getInlineRichSelectionFormat } from '../functions/wysiwyg-inline-rich-selection'
import type { IInlineRichMark, IInlineRichStyle } from '../functions/wysiwyg-inline-rich-selection'
import { INLINE_RICH_TEXT_STYLES } from '../functions/wysiwyg-inline-rich-text'

export type IInlineRichFormatting = ReturnType<typeof useInlineRichFormatting>

/**
 * Formatting of the selection of an `inlineRich` editor, for controls outside of it (a host app's panel): the
 * selection's current values ("mixed" included), applying a value, previewing one, and the quiet selection. Values
 * apply to the editor's selection, also while the focus is in those controls.
 */
export function useInlineRichFormatting(getEditor: () => Editor | undefined) {
  const state = computed(() => {
    const editor = getEditor()

    if (!editor) {
      return
    }

    const { selection, doc, storedMarks } = editor.state
    const { from, to, empty } = selection

    // (a caret: the marks typing would get)
    const nodes: JSONContent[] = empty
      ? [{ type: 'text', text: '', marks: (storedMarks ?? selection.$from.marks()).map(mark => mark.toJSON()) }]
      : doc.cut(from, to).toJSON().content?.[0]?.content ?? []

    return {
      ...getInlineRichSelectionFormat(nodes),
      isEmpty: empty,
      // (reference chips by their label)
      text: empty ? '' : doc.textBetween(from, to, ' ', node => String(node.attrs.label ?? '')),
    }
  })

  function chain() {
    return getEditor()!.chain()
  }

  function toggle(mark: IInlineRichMark) {
    const commands = { bold: 'toggleBold', italic: 'toggleItalic', underline: 'toggleUnderline', strike: 'toggleStrike' } as const

    chain()[commands[mark]]().run()
  }

  /** Sets several styles in one step (`null` clears one) */
  function setStyles(styles: Partial<Record<IInlineRichStyle, string | null>>) {
    const command = chain().setMark('textStyle', styles)

    // (a weight replaces bold, whose tag would win over it)
    if ('fontWeight' in styles) {
      command.unsetBold()
    }

    command.removeEmptyTextStyle().run()
  }

  function setStyle(style: IInlineRichStyle, value: string | null) {
    setStyles({ [style]: value })
  }

  function setSelectionState(meta: Partial<IInlineRichSelectionState>) {
    const editor = getEditor()

    editor?.view.dispatch(editor.state.tr.setMeta(inlineRichSelectionKey, meta).setMeta('addToHistory', false))
  }

  /** Shows values over the selection without applying them; `null` ends the preview */
  function preview(styles: Partial<Record<IInlineRichStyle, string>> | null) {
    const css = styles
      ? Object.fromEntries(INLINE_RICH_TEXT_STYLES.flatMap(({ attr, property }) => styles[attr] ? [[property, styles[attr]]] : []))
      : undefined

    setSelectionState({ preview: css })
  }

  return {
    state,
    toggle,
    setStyle,
    setStyles,
    preview,
    setQuiet: (isQuiet: boolean) => setSelectionState({ isQuiet }),
    clear: () => chain().unsetAllMarks().run(),
  }
}
