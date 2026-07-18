import { ListKit } from '@tiptap/extension-list'
import type { ListKitOptions } from '@tiptap/extension-list'

export function list(options?: ListKitOptions) {
  return ListKit.configure({
    ...options,
  })
}
