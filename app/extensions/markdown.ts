import type { MarkdownExtensionOptions } from '@tiptap/markdown'
import { Markdown } from '@tiptap/markdown'

export function markdown(options?: MarkdownExtensionOptions) {
  return Markdown.configure({
    ...options,
    markedOptions: {
      gfm: true,
      ...options?.markedOptions,
    },
  })
}
