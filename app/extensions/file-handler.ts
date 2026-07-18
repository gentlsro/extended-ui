import type { FileHandlePluginOptions } from '@tiptap/extension-file-handler'
import { FileHandler } from '@tiptap/extension-file-handler'

// Functions
import { handleFileInsert } from '../functions/insert-file'

// Store
import type { useWysiwygStore } from '../stores/wysiwyg.store'

export function fileHandler(payload: {
  options?: FileHandlePluginOptions
  getStore: () => ReturnType<typeof useWysiwygStore>
}) {
  const { options, getStore } = payload

  return FileHandler.configure({
    onDrop: (_, files, pos) => handleFileInsert({ files, getStore, pos }),
    onPaste: (_, files) => handleFileInsert({ files, getStore }),

    ...options,
  })
}
