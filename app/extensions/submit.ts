import { Extension } from '@tiptap/core'
import { splitTaskItem } from './task-item'

type SubmitExtensionOptions = {
  onSubmit: () => void
  submitOnEnter?: boolean
  isMentionActive?: () => boolean
}

export function submit(options: (() => void) | SubmitExtensionOptions) {
  const { onSubmit, submitOnEnter = false, isMentionActive } = typeof options === 'function'
    ? { onSubmit: options, submitOnEnter: false, isMentionActive: undefined }
    : options

  if (!submitOnEnter) {
    return Extension.create({
      name: 'submit',

      addKeyboardShortcuts() {
        return {
          'Mod-Enter': () => {
            onSubmit()

            return true
          },
        }
      },
    })
  }

  return Extension.create({
    name: 'submit',
    // Runs before StarterKit HardBreak (Shift-Enter) and ListItem/BaseKeymap (Enter)
    priority: 1000,

    addKeyboardShortcuts() {
      const insertSoftBreak = () => this.editor.commands.setHardBreak()

      return {
        'Enter': () => {
          if (isMentionActive?.() || (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches)) {
            return false
          }

          onSubmit()

          return true
        },
        // Standard block-level Enter: splits list/task items (or lifts empty ones), newlines in code, or splits paragraphs
        'Shift-Enter': () => this.editor.commands.first(({ commands }) => [
          () => commands.splitListItem('listItem'),
          () => commands.command(splitTaskItem),
          () => commands.newlineInCode(),
          () => commands.createParagraphNear(),
          () => commands.liftEmptyBlock(),
          () => commands.splitBlock(),
        ]),
        'Control-Enter': insertSoftBreak,
        'Mod-Enter': insertSoftBreak,
      }
    },
  })
}
