// Store
import type { useWysiwygStore } from '../stores/wysiwyg.store'

// Functions
import { insertFileImageElement } from './insert-file-image'
import { insertFileElements } from './insert-file-elements'

/**
 * Handles the file insertion
 */
export function handleFileInsert(payload: {
  files: File[]
  pos?: number
  getStore: () => ReturnType<typeof useWysiwygStore>
}) {
  const { files, pos, getStore } = payload
  const { files: filesStore, modifiers } = getStore()
  const { onImageInsert = insertFileImageElement } = modifiers.value ?? {}

  const droppedFiles = files.map(file => new FileModel({ file, customData: { uuid: generateUUID() } }))

  // If the `preferInlineImage` modifier is enabled, we insert the image files inline
  if (modifiers.value?.preferInlineImage) {
    const nonImageFiles = droppedFiles
      .filter(file => !file.file.type.startsWith('image/'))

    const imageFiles = droppedFiles
      .filter(file => file.file.type.startsWith('image/'))

    filesStore.value = [...(filesStore.value ?? []), ...nonImageFiles]

    imageFiles.forEach(file => {
      onImageInsert({ img: file, getStore, pos })
    })

    insertFileElements({ files: nonImageFiles, getStore, pos })

    return
  }

  filesStore.value = [...(filesStore.value ?? []), ...droppedFiles]
  insertFileElements({ files: droppedFiles, getStore, pos })
}
