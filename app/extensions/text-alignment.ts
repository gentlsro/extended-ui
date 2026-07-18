import { TextAlign } from '@tiptap/extension-text-align'
import type { TextAlignOptions } from '@tiptap/extension-text-align'

export function textAlignment(options?: TextAlignOptions) {
  return TextAlign.configure({
    types: ['heading', 'paragraph'],

    ...options,
  })
}
