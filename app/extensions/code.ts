import Code from '@tiptap/extension-code'
import type { CodeOptions } from '@tiptap/extension-code'

export function code(options?: CodeOptions) {
  return Code
    .configure(options)
    .extend({ excludes: 'code' })
}
