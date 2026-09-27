import { CodeBlock } from '@tiptap/extension-code-block'
import type { CodeBlockOptions } from '@tiptap/extension-code-block'
import { createHighlightPlugin } from 'prosemirror-highlight'

// Functions
import { createVueNodeViewRenderer } from '../functions/create-vue-node-view-renderer'
import { shikiHighlightParser } from '../functions/shiki-highlight-parser'

// Components
import WysiwygCodeBlockComponent from '../components/WysiwygCodeBlock.vue'

/**
 * tiptap's code block (```` ``` ```` input rule, markdown fences, keyboard handling) rendered by
 * `WysiwygCodeBlock` (language picker) and highlighted with Shiki
 */
export function wysiwygCodeBlockNode(options?: Partial<CodeBlockOptions>) {
  return CodeBlock.extend({
    addNodeView() {
      return createVueNodeViewRenderer(WysiwygCodeBlockComponent)
    },

    addProseMirrorPlugins() {
      return [
        ...(this.parent?.() ?? []),
        createHighlightPlugin({ parser: shikiHighlightParser, nodeTypes: [this.name] }),
      ]
    },
  }).configure({
    enableTabIndentation: true,
    ...options,
  })
}
