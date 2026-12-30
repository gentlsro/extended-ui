import type { useWysiwygStore } from '../stores/wysiwyg.store'

import { registerWysiwygImageUpload, trackImageInsertion, uploadWysiwygImage } from './wysiwyg-image-uploads'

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
    const { dataId, previewUrl } = registerWysiwygImageUpload(img.file, getStore)

    trackImageInsertion(editor.value, loadImageSize(previewUrl).then(size => {
      insertImage({ src: '', dataId, ...size })
      uploadWysiwygImage(dataId)
    }))

    return
  }

  // Uploaded later by the app: the image goes in as a data URL
  if (img instanceof FileModel) {
    const reader = new FileReader()

    trackImageInsertion(editor.value, new Promise(resolve => {
      reader.onload = async e => {
        const dataUrl = e.target?.result as string
        const size = await loadImageSize(dataUrl)

        insertImage({ src: dataUrl, ...size })
        resolve()
      }
      reader.onerror = () => resolve()
      reader.readAsDataURL(img.file)
    }))

    return
  }

  const src = getLocalImageUrl(img.path)

  if (!src) {
    return
  }

  trackImageInsertion(editor.value, loadImageSize(src).then(size => insertImage({ src, ...size })))
}
