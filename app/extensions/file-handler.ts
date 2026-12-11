import type { FileHandlePluginOptions } from '@tiptap/extension-file-handler'
import { FileHandler } from '@tiptap/extension-file-handler'

import { handleFileInsert } from '../functions/insert-file'

import type { useWysiwygStore } from '../stores/wysiwyg.store'

export function fileHandler(payload: {
  options?: FileHandlePluginOptions
  getStore: () => ReturnType<typeof useWysiwygStore>
}) {
  const { options, getStore } = payload

  return FileHandler.extend({
    // Chrome puts a dragged <img> into `dataTransfer.files`, so moving an image inside the editor looked like
    // dropping a new file: the handler inserted a copy and the original stayed. A drag that started in this
    // editor (`view.dragging`) is ProseMirror's move, not an upload
    addProseMirrorPlugins() {
      const plugins = this.parent?.() ?? []

      plugins.forEach(plugin => {
        const handleDrop = plugin.props.handleDrop

        if (handleDrop) {
          plugin.props.handleDrop = function (view, ...args) {
            return view.dragging
              ? false
              : handleDrop.call(this, view, ...args)
          }
        }
      })

      return plugins
    },
  }).configure({
    onDrop: (_, files, pos) => handleFileInsert({ files, getStore, pos }),
    onPaste: (_, files) => handleFileInsert({ files, getStore }),

    ...options,
  })
}
