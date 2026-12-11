import type { useWysiwygStore } from '../stores/wysiwyg.store'

/**
 * Calculates the display size for an image, capped at maxSize while preserving aspect ratio
 */
function getConstrainedImageSize(
  naturalWidth: number,
  naturalHeight: number,
  maxSize = 400,
): { width: number, height: number } {
  if (naturalWidth <= maxSize && naturalHeight <= maxSize) {
    return { width: naturalWidth, height: naturalHeight }
  }

  const aspectRatio = naturalWidth / naturalHeight

  if (naturalWidth > naturalHeight) {
    return {
      width: maxSize,
      height: Math.round(maxSize / aspectRatio),
    }
  } else {
    return {
      width: Math.round(maxSize * aspectRatio),
      height: maxSize,
    }
  }
}

/**
 * Inline images being uploaded, by the image node's `dataId`. They stay out of the `files` model, as the data URLs
 * they replace did; the node shows the local file and its progress until the uploaded address is in its `src`
 */
export type IWysiwygImageUpload = {
  file: FileModel
  previewUrl: string
  /** The uploaded address, kept to restore it when undo/redo brings back the node from before it was uploaded */
  uploadedSrc?: string
}

export const wysiwygImageUploads = reactive(new Map<string, IWysiwygImageUpload>())

type IEditor = NonNullable<ReturnType<typeof useWysiwygStore>['editor']['value']>

/**
 * Puts the uploaded address in every image node of that upload; it does not go in the undo history, so undoing
 * removes the image instead of bringing back the local preview
 */
export function applyUploadedImageSrc(editor: IEditor | undefined, dataId: string, src: string) {
  if (!editor || editor.isDestroyed) {
    return
  }

  const { tr } = editor.state

  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'wysiwygImage' && node.attrs.dataId === dataId && node.attrs.src !== src) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, src })
    }
  })

  if (tr.docChanged) {
    editor.view.dispatch(tr.setMeta('addToHistory', false))
  }
}

/**
 * Uploads an inline image; the address goes in once the browser has it, so the image does not blink
 */
export function uploadWysiwygImage(dataId: string, getStore: () => ReturnType<typeof useWysiwygStore>) {
  const upload = wysiwygImageUploads.get(dataId)

  if (!upload || upload.file.isUploading) {
    return
  }

  upload.file.upload({
    onComplete: res => {
      const path = (res?.data?.uploadedFiles?.[0] as IFile | undefined)?.path ?? upload.file.path
      const src = getLocalImageUrl(path)

      if (!src) {
        return
      }

      const preload = new Image()

      preload.onload = preload.onerror = () => {
        upload.uploadedSrc = src
        applyUploadedImageSrc(getStore().editor.value, dataId, src)
        URL.revokeObjectURL(upload.previewUrl)
      }
      preload.src = src
    },
    onError: error => console.error('[Wysiwyg] Image upload failed', error),
  })
}

/**
 * Registers a local image file for upload under a new `dataId` and returns it with its preview
 */
export function registerWysiwygImageUpload(file: File) {
  const dataId = generateUUID()
  const previewUrl = URL.createObjectURL(file)

  wysiwygImageUploads.set(dataId, {
    file: new FileModel({
      file,
      customData: { uuid: dataId },
    }),
    previewUrl,
  })

  return { dataId, previewUrl }
}

function loadImageSize(src: string) {
  return new Promise<{ width: number, height: number }>(resolve => {
    const imgEl = new Image()

    imgEl.onload = () => resolve(getConstrainedImageSize(imgEl.naturalWidth, imgEl.naturalHeight))
    imgEl.onerror = () => resolve({ width: 0, height: 0 })
    imgEl.src = src
  })
}

/**
 * Inserts a file image element into the editor
 */
export function insertFileImageElement(payload: {
  img: FileModel | IFile
  pos?: number
  getStore: () => ReturnType<typeof useWysiwygStore>
}) {
  const { img, pos, getStore } = payload
  const { editor, modifiers } = getStore()

  const insertContent = (content: string | Record<string, any>) => {
    const chain = editor.value?.chain().focus()

    if (!isNil(pos)) {
      chain?.insertContentAt(pos, content).run()
    } else {
      chain?.insertContent(content).run()
    }
  }

  const insertImage = (attrs: { src: string, dataId?: string, width: number, height: number }) => {
    insertContent({
      type: 'wysiwygImage',
      attrs: {
        alt: img.name,
        style: 'border-radius:4px;',
        ...attrs,
        width: attrs.width || null,
        height: attrs.height || null,
      },
    })
  }

  // Uploaded right away: the model gets the file's address, never the image's bytes
  if (img instanceof FileModel && modifiers.value?.uploadFilesImmediately) {
    const { dataId, previewUrl } = registerWysiwygImageUpload(img.file)

    loadImageSize(previewUrl).then(size => {
      insertImage({ src: '', dataId, ...size })
      uploadWysiwygImage(dataId, getStore)
    })

    return
  }

  // Uploaded later by the app: the image goes in as a data URL
  if (img instanceof FileModel) {
    const reader = new FileReader()

    reader.onload = async e => {
      const dataUrl = e.target?.result as string

      insertImage({
        src: dataUrl,
        ...await loadImageSize(dataUrl),
      })
    }

    reader.readAsDataURL(img.file)

    return
  }

  const src = getLocalImageUrl(img.path)

  if (!src) {
    return
  }

  loadImageSize(src).then(size => insertImage({ src, ...size }))
}
