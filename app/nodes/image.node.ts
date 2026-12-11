import { mergeAttributes, Node } from '@tiptap/vue-3'

import { createVueNodeViewRenderer } from '../functions/create-vue-node-view-renderer'
import { wysiwygImageFreeX } from '../functions/wysiwyg-image-layout'

import WysiwygImageComponent from '../components/WysiwygImage.vue'

export function wysiwygImageNode() {
  return Node.create({
    name: 'wysiwygImage',
    inline: true,
    group: 'inline',
    selectable: true,
    atom: true,

    parseHTML() {
      return [{ tag: 'img' }]
    },

    renderHTML({ HTMLAttributes }) {
      return ['img', mergeAttributes(HTMLAttributes)]
    },

    addAttributes() {
      return {
        dataId: {
          default: null,
          parseHTML: element => element.getAttribute('data-id'),
          renderHTML: attributes => {
            return { 'data-id': attributes.dataId }
          },
        },
        width: {
          default: null,
          parseHTML: element => element.getAttribute('width'),
          renderHTML: attributes => {
            if (!attributes.width) {
              return {}
            }

            return { width: attributes.width }
          },
        },
        height: {
          default: null,
          parseHTML: element => element.getAttribute('height'),
          renderHTML: attributes => {
            if (!attributes.height) {
              return {}
            }

            return { height: attributes.height }
          },
        },
        alt: {
          default: '',
          parseHTML: element => element.getAttribute('alt'),
          renderHTML: attributes => {
            return { alt: attributes.alt }
          },
        },
        src: {
          default: '',
          parseHTML: element => element.getAttribute('src'),
          renderHTML: attributes => {
            return { src: attributes.src }
          },
        },
        // The image as it was before it was drawn on, to go back to
        originalSrc: {
          default: null,
          parseHTML: element => element.getAttribute('data-original-src'),
          renderHTML: attributes => {
            if (!attributes.originalSrc) {
              return {}
            }

            return { 'data-original-src': attributes.originalSrc }
          },
        },
        style: {
          default: null,
          parseHTML: element => element.getAttribute('style'),
          renderHTML: attributes => {
            return { style: attributes.style }
          },
        },
        float: {
          default: null,
          parseHTML: element => element.getAttribute('float'),
          renderHTML: attributes => {
            return { float: attributes.float }
          },
        },
        // Where across the text a free image sits, see `wysiwygImageFloat`
        freeX: {
          default: null,
          parseHTML: element => {
            const value = element.getAttribute('data-free-x')

            return value === null
              ? null
              : wysiwygImageFreeX(value)
          },
          renderHTML: attributes => {
            if (attributes.freeX === null || attributes.freeX === undefined) {
              return {}
            }

            return { 'data-free-x': attributes.freeX }
          },
        },
        objectFit: {
          default: null,
          parseHTML: element => element.getAttribute('data-object-fit'),
          renderHTML: attributes => {
            if (!attributes.objectFit) {
              return {}
            }

            return { 'data-object-fit': attributes.objectFit }
          },
        },
      }
    },

    // Markdown serialization - renders image as HTML img that can be parsed back
    renderMarkdown(node) {
      const dataId = node.attrs?.dataId ?? ''
      const src = node.attrs?.src ?? ''
      const alt = node.attrs?.alt ?? ''
      const width = node.attrs?.width ?? ''
      const height = node.attrs?.height ?? ''
      const style = node.attrs?.style ?? ''
      const float = node.attrs?.float ?? ''
      const objectFit = node.attrs?.objectFit ?? ''
      const freeX = node.attrs?.freeX ?? ''
      const originalSrc = node.attrs?.originalSrc ?? ''

      // Build attributes string, only including non-empty values
      const attrs = [
        dataId ? `data-id="${dataId}"` : '',
        src ? `src="${src}"` : '',
        alt ? `alt="${alt}"` : '',
        width ? `width="${width}"` : '',
        height ? `height="${height}"` : '',
        style ? `style="${style}"` : '',
        float ? `float="${float}"` : '',
        freeX !== '' ? `data-free-x="${freeX}"` : '',
        objectFit ? `data-object-fit="${objectFit}"` : '',
        originalSrc ? `data-original-src="${originalSrc}"` : '',
      ].filter(Boolean).join(' ')

      // Render as inline HTML that parseHTML can recognize
      return `<img ${attrs}>`
    },

    addNodeView() {
      return createVueNodeViewRenderer(WysiwygImageComponent)
    },
  })
}
