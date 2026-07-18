import { Extension } from '@tiptap/core'

export function submit(onSubmit: () => void) {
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
