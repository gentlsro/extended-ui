import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'

import type { useWysiwygStore } from '../stores/wysiwyg.store'

type IGetStore = () => ReturnType<typeof useWysiwygStore>

/**
 * Inline images being uploaded, by the image node's `dataId`. They stay out of the `files` model, as the data URLs
 * they replace did; the node shows the local file and its progress until the uploaded address is in its `src`
 */
export type IWysiwygImageUpload = {
  file: FileModel
  previewUrl: string
  /** The address a drawing replaces, saved until the drawing has its own */
  previousSrc?: string
  /** The uploaded address, kept to restore it when undo/redo brings back the node from before it was uploaded */
  uploadedSrc?: string
}

export const wysiwygImageUploads = reactive(new Map<string, IWysiwygImageUpload>())

// The editor each upload was started in (outside the reactive map: a store must not become deeply reactive)
const uploadStores = new Map<string, IGetStore>()

/**
 * Registers a local image file for upload under a new `dataId` and returns it with its preview
 */
export function registerWysiwygImageUpload(file: File, getStore: IGetStore, previousSrc?: string) {
  const dataId = generateUUID()
  const previewUrl = URL.createObjectURL(file)

  uploadStores.set(dataId, getStore)
  wysiwygImageUploads.set(dataId, {
    file: new FileModel({
      file,
      customData: { uuid: dataId },
    }),
    previewUrl,
    previousSrc,
  })

  return { dataId, previewUrl }
}

/** Forgets the uploads of an editor that was closed: until then undo can bring any of them back */
export function releaseImageUploads(getStore: IGetStore) {
  const store = getStore()

  for (const [dataId, getUploadStore] of uploadStores) {
    if (getUploadStore() === store) {
      URL.revokeObjectURL(wysiwygImageUploads.get(dataId)?.previewUrl ?? '')
      uploadStores.delete(dataId)
      wysiwygImageUploads.delete(dataId)
    }
  }
}

/**
 * Puts the uploaded address in every image node of that upload; it does not go in the undo history, so undoing
 * removes the image instead of bringing back the local preview
 */
export function applyUploadedImageSrc(editor: Editor | undefined, dataId: string, src: string) {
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
export function uploadWysiwygImage(dataId: string) {
  const upload = wysiwygImageUploads.get(dataId)

  if (!upload || (upload.file.isUploading && !upload.file.hasError)) {
    return
  }

  const fail = (error: unknown) => {
    upload.file.hasError = true
    upload.file.uploadProgress = 0
    console.error('[Wysiwyg] Image upload failed', error)
  }

  upload.file.hasError = false
  upload.file.upload({
    onComplete: res => {
      const path = (res?.data?.uploadedFiles?.[0] as IFile | undefined)?.path ?? upload.file.path
      const src = getLocalImageUrl(path)

      if (!src) {
        fail(new Error('The server returned no address'))

        return
      }

      const preload = new Image()

      preload.onload = preload.onerror = () => {
        upload.uploadedSrc = src
        applyUploadedImageSrc(uploadStores.get(dataId)?.().editor.value, dataId, src)
        URL.revokeObjectURL(upload.previewUrl)
      }
      preload.src = src
    },
    onError: fail,
  }).catch(fail)
}

/** The uploads the document still waits for. An image removed from it is not one of them */
function getPendingUploads(doc: ProseMirrorNode) {
  const pending = new Set<IWysiwygImageUpload>()

  doc.descendants(node => {
    const upload = node.type.name === 'wysiwygImage' && !node.attrs.src
      ? wysiwygImageUploads.get(node.attrs.dataId)
      : undefined

    if (upload) {
      pending.add(upload)
    }
  })

  return [...pending]
}

/**
 * The document to save: an image still uploading has no address yet, so it is left out (a drawing keeps the image it
 * replaces). It comes in with the next change, when the address arrives
 */
export function getDocWithoutPendingImages(editor: Editor) {
  const { doc, tr } = editor.state

  if (!wysiwygImageUploads.size || !getPendingUploads(doc).length) {
    return doc
  }

  doc.descendants((node, pos) => {
    const upload = node.type.name === 'wysiwygImage' && !node.attrs.src
      ? wysiwygImageUploads.get(node.attrs.dataId)
      : undefined

    if (!upload) {
      return
    }

    const at = tr.mapping.map(pos)

    if (upload.previousSrc) {
      tr.setNodeAttribute(at, 'src', upload.previousSrc)
    } else {
      tr.delete(at, at + node.nodeSize)
    }
  })

  return tr.doc
}

/**
 * Waits for the images still uploading: `true` once each has its address or was removed, `false` as soon as one
 * failed. `undefined` when there is nothing to wait for, so that a save without uploads stays synchronous
 */
export function waitForImageUploads(editor: Editor): Promise<boolean> | undefined {
  const getPending = () => editor.isDestroyed
    ? []
    : getPendingUploads(editor.state.doc)

  if (!getPending().length) {
    return
  }

  return new Promise(resolve => {
    const scope = effectScope(true)

    function check() {
      const pending = getPending()
      const hasFailed = pending.some(upload => upload.file.hasError)

      if (pending.length && !hasFailed) {
        return
      }

      scope.stop()
      editor.off('update', check)
      editor.off('destroy', check)
      resolve(!hasFailed)
    }

    editor.on('update', check)
    editor.on('destroy', check)
    // An upload handler may report a failure on the file only
    scope.run(() => watch(() => getPending().some(upload => upload.file.hasError), check))
    check()
  })
}
