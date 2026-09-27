import { StarterKit } from '@tiptap/starter-kit'
import type { StarterKitOptions } from '@tiptap/starter-kit'

export function starterKit(options?: StarterKitOptions) {
  return StarterKit.configure({
    code: false,
    // Code blocks come from `wysiwygCodeBlockNode()`
    codeBlock: false,
    horizontalRule: false,
    // Lists come from `list()`
    bulletList: false,
    listItem: false,
    listKeymap: false,
    orderedList: false,
    dropcursor: {
      color: 'var(--color-primary)',
      width: 2,
    },
    // Links come from `wysiwygLinkNode()`
    link: false,
    paragraph: { HTMLAttributes: { style: 'align-content: center' } },
    ...options,
  })
}
