import { CodeBlock } from '@tiptap/extension-code-block'
import type { CodeBlockOptions } from '@tiptap/extension-code-block'
import type { EditorState } from '@tiptap/pm/state'
import { createHighlightPlugin } from 'prosemirror-highlight'

import { createVueNodeViewRenderer } from '../functions/create-vue-node-view-renderer'
import { shikiHighlightParser } from '../functions/shiki-highlight-parser'

import WysiwygCodeBlockComponent from '../components/WysiwygCodeBlock.vue'

// Converting a block clears incompatible children, even outside the text
// selection. Hard breaks can become newlines, but embedded objects would vanish.
function canConvertToCode(state: EditorState) {
  const { from, to } = state.selection
  let allowed = true
  state.doc.nodesBetween(from, to, node => {
    if (!allowed || !node.isTextblock) {
      return allowed
    }

    allowed = node.children.every(child => child.isText || child.type === state.schema.linebreakReplacement)

    return false
  })

  return allowed
}

/**
 * tiptap's code block (```` ``` ```` input rule, markdown fences, keyboard handling) rendered by
 * `WysiwygCodeBlock` (language picker) and highlighted with Shiki
 */
export function wysiwygCodeBlockNode(options?: Partial<CodeBlockOptions>) {
  return CodeBlock.extend({
    addCommands() {
      return {
        setCodeBlock: attributes => ({ state, commands }) =>
          canConvertToCode(state) && commands.setNode(this.name, attributes),
        toggleCodeBlock: attributes => ({ state, commands }) =>
          canConvertToCode(state) && commands.toggleNode(this.name, 'paragraph', attributes),
      }
    },

    addNodeView() {
      return createVueNodeViewRenderer(WysiwygCodeBlockComponent)
    },

    addProseMirrorPlugins() {
      return [
        ...(this.parent?.() ?? []),
        createHighlightPlugin({
          parser: shikiHighlightParser,
          nodeTypes: [this.name],
        }),
      ]
    },
  }).configure({
    enableTabIndentation: true,
    ...options,
  })
}
