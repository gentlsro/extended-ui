import type { useWysiwygStore } from '../stores/wysiwyg.store'

/**
 * Handles the uploading of files in the editor
 */
export function insertFileElements(payload: {
  files: FileModel[] | IFile[]
  pos?: number
  getStore: () => ReturnType<typeof useWysiwygStore>
}) {
  const { files, pos, getStore } = payload
  const { editor } = getStore()

  files.forEach(file => {
    const isFileModel = file instanceof FileModel

    /**
     * In case we're just inserting files that already exist (~ are already uploaded),
     * we just put them into the editor and provide them to the `wysiwyg-file` extension
     */
    if (!isFileModel) {
      editor.value
        ?.chain()
        .focus()
        .insertContent(`<span uuid="${generateUUID()}" filepath="${file.path}" data-type="wysiwyg-file" />`)
        .run()
    }

    // Othwerwise, we upload the files and then do the same as above
    else {
      // If the files are added through D'n'D, insert them at the cursor position
      if (!isNil(pos)) {
        editor.value
          ?.chain()
          .focus()
          .insertContentAt(pos, `<span uuid="${file.customData?.uuid}" data-type="wysiwyg-file" />`)
          .run()
      }

      // Otherwise, insert the files at the current location in editor
      else {
        editor.value
          ?.chain()
          .focus()
          .insertContent(`<span uuid="${file.customData?.uuid}" data-type="wysiwyg-file" />`)
          .run()
      }
    }
  })
}
