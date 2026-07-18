import type { Editor } from '@tiptap/vue-3'

export type IWysiwygCommand = {
  /**
   * The id of the command
   */
  id: string

  /**
   * The label of the command
   */
  label: string | (() => string)

  /**
   * The icon of the command
   */
  icon: string | (() => string)

  /**
   * The group of the command
   */
  group?: string | (() => string)

  /**
   * The function to execute when the command is triggered
   */
  execute: (payload: {
    editor: Editor
  }) => void
}
