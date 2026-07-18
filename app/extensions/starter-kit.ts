import { StarterKit } from '@tiptap/starter-kit'
import type { StarterKitOptions } from '@tiptap/starter-kit'

export function starterKit(options?: StarterKitOptions) {
  return StarterKit.configure({
    code: false,
    horizontalRule: false,
    dropcursor: {
      color: 'var(--color-primary',
      width: 2,
    },
    link: { openOnClick: false },
    paragraph: { HTMLAttributes: { style: 'align-content: center' } },
    ...options,
  })
}
