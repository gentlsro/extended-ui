import type { MarkdownExtensionOptions } from '@tiptap/markdown'
import { Markdown } from '@tiptap/markdown'
import { Marked } from 'marked'

// Tiptap installs tokenizers with use(). Sharing the default parser accumulates
// another set on every SSR request and carries custom syntax into other editors.
export function createEditorParser() {
  // Tiptap types the parser as the callable singleton but uses its instance API.
  return new Marked() as unknown as NonNullable<MarkdownExtensionOptions['marked']>
}

export function markdown(options?: MarkdownExtensionOptions) {
  return Markdown.configure({
    ...options,
    marked: options?.marked ?? createEditorParser(),
    markedOptions: {
      gfm: true,
      ...options?.markedOptions,
    },
  })
}
