// Store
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
    return { width: maxSize, height: Math.round(maxSize / aspectRatio) }
  } else {
    return { width: Math.round(maxSize * aspectRatio), height: maxSize }
  }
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
  const { editor } = getStore()

  const insertContent = (content: string) => {
    if (!isNil(pos)) {
      editor.value
        ?.chain()
        .focus()
        .insertContentAt(pos, content)
        .run()
    } else {
      editor.value
        ?.chain()
        .focus()
        .insertContent(content)
        .run()
    }
  }

  if (img instanceof FileModel) {
    const reader = new FileReader()

    reader.onload = e => {
      const dataUrl = e.target?.result as string

      // Load the image to get its intrinsic dimensions
      const imgEl = new Image()
      imgEl.onload = () => {
        const { width, height } = getConstrainedImageSize(imgEl.naturalWidth, imgEl.naturalHeight)
        const content = `<img
          src="${dataUrl}"
          alt="${img.name}"
          width="${width}"
          height="${height}"
          style="border-radius:4px;"
        />`

        insertContent(content)
      }
      imgEl.src = dataUrl
    }

    reader.readAsDataURL(img.file)
  } else {
    const src = getLocalImageUrl(img.path)

    if (!src) {
      return
    }

    // Load the image to get its intrinsic dimensions
    const imgEl = new Image()
    imgEl.onload = () => {
      const { width, height } = getConstrainedImageSize(imgEl.naturalWidth, imgEl.naturalHeight)
      const content = `<img
        src="${src}"
        alt="${img.name}"
        width="${width}"
        height="${height}"
        style="border-radius:4px;"
      />`

      insertContent(content)
    }
    imgEl.src = src
  }
}
