import { mergeAttributes, Node } from '@tiptap/vue-3'

// Functions
import { createVueNodeViewRenderer } from '../functions/create-vue-node-view-renderer'

// Components
import WysiwygFileComponent from '../components/WysiwygFile.vue'

export function fileNode() {
  return Node.create({
    name: 'wysiwygFile',
    group: 'inline',
    inline: true, // Ensure the node is inline
    draggable: true,
    // atom: true,

    parseHTML() {
      return [{ tag: 'span[data-type="wysiwyg-file"]' }]
    },

    renderHTML({ HTMLAttributes }) {
      return ['span', mergeAttributes(HTMLAttributes, { 'data-type': 'wysiwyg-file' })]
    },

    addAttributes() {
      return {
        // UUID
        uuid: {
          default: '',
        },

        // File path
        filepath: {
          default: '',
        },
      }
    },

    // Markdown serialization - renders file as HTML span that can be parsed back
    renderMarkdown(node) {
      const uuid = node.attrs?.uuid ?? ''
      const filepath = node.attrs?.filepath ?? ''

      // Render as inline HTML that parseHTML can recognize
      return `<span data-type="wysiwyg-file" uuid="${uuid}" filepath="${filepath}"></span>`
    },

    addNodeView() {
      return createVueNodeViewRenderer(WysiwygFileComponent)
    },
  })
}
