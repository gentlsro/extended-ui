import { Node } from '@tiptap/core'

export function wysiwygPreMentionNode() {
  return Node.create({
    name: 'pre-mention-span',
    inline: true,
    content: 'inline*',
    group: 'inline',
    selectable: false,
    atom: true,

    addAttributes() {
      return {
        // ID
        id: {
          default: null,
          parseHTML: element => {
            return element.getAttribute('data-id')
          },
          renderHTML: attributes => {
            return {
              ...(attributes.id && { 'data-id': attributes.id }),
            }
          },
        },

        // Type
        type: {
          default: null,
          parseHTML: element => {
            return element.getAttribute('data-type')
          },
          renderHTML: attributes => {
            return {
              ...(attributes.type && { 'data-type': attributes.type }),
            }
          },
        },
      }
    },

    parseHTML() {
      return [
        { tag: 'span[data-type="pre-mention"]' },
      ]
    },

    renderHTML({ HTMLAttributes }) {
      return ['span', HTMLAttributes, 0]
    },

    // Markdown serialization - renders pre-mention as inline HTML
    renderMarkdown(node, helpers) {
      const id = node.attrs?.id ?? ''
      const content = node.content ? helpers.renderChildren(node.content) : ''

      return `<span data-type="pre-mention" data-id="${id}">${content}</span>`
    },
  })
}
