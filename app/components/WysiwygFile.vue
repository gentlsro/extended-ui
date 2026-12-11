<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'

import { useWysiwygStore } from '../stores/wysiwyg.store'

const props = defineProps(nodeViewProps)
const { node } = props

const { editor, files, modifiers } = useWysiwygStore()

// Utils
// Counts how many times a file is referenced in the editor
function countFileReferencesInEditor() {
  if (!editor.value) {
    return 0
  }

  let count = 0
  editor.value.state.doc.descendants(node => {
    if (node.type.name === 'wysiwygFile') {
      const matchesPath = filePath.value && node.attrs.filepath === filePath.value

      if (matchesPath) {
        count++
      }
    }
  })

  return count
}

const { uploadFilesImmediately } = modifiers.value ?? {}
const isEditable = computed(() => editor.value?.isEditable)

const fileUuid = ref(node.attrs.uuid)
const filePath = ref(node.attrs.filepath)

const fileIdx = computed(() => files.value?.findIndex(f => {
  if (f instanceof FileModel) {
    return f.customData?.uuid === fileUuid.value
  }

  if ('path' in f) {
    return f.path === filePath.value
  }

  return false
}))

const file = computed(() => {
  if (!isNil(fileIdx.value) && fileIdx.value !== -1) {
    return files.value?.[fileIdx.value]
  }

  return undefined
})

function handleRemove() {
  if (!file.value) {
    return
  }

  const isStillReferenced = countFileReferencesInEditor() > 1

  modifiers.value?.onFileRemoved?.({
    file: file.value,
    getStore: () => useWysiwygStore(),
    isStillReferenced,
  })

  props.deleteNode()
}

function startUpload() {
  if (!(file.value instanceof FileModel)) {
    return
  }

  file.value.upload({
    onComplete: res => {
      // Replace the file in store with the uploaded file
      // and update the `filepath` attribute
      const file = res.data.uploadedFiles[0] as IFile

      if (file) {
        if (!isNil(fileIdx.value) && fileIdx.value !== -1) {
          files.value = files.value?.toSpliced(fileIdx.value, 1, file) ?? []
        }

        filePath.value = file.path
        props.updateAttributes({ filepath: file.path })
      }
    },
    onError: error => console.error('[Wysiwyg] File upload failed', error),
  })
}

// Potentially upload the file once the node is mounted
onMounted(() => {
  nextTick(() => {
    if (uploadFilesImmediately) {
      startUpload()
    }
  })
})

// Chip
const { formatBytes } = useNumber()

const fileName = computed(() => file.value?.name ?? filePath.value?.split('/').at(-1) ?? '')
const fileType = computed(() => file.value?.type ?? '')
const isImage = computed(() => fileType.value.startsWith('image/'))

const size = computed(() => {
  if (!file.value) {
    return ''
  }

  return formatBytes(file.value instanceof FileModel
    ? file.value.file.size
    : ((file.value as IFile).size ?? 0))
})

const uploadState = computed(() => {
  if (!(file.value instanceof FileModel)) {
    return 'uploaded'
  }

  if (file.value.hasError) {
    return 'failed'
  }

  return file.value.isUploading
    ? 'uploading'
    : file.value.isUploaded ? 'uploaded' : 'pending'
})

// Uploading never changes the chip's width: a spinner replaces the icon and a thin bar fills the bottom edge
const isBusy = computed(() => {
  return uploadState.value === 'uploading' || (uploadState.value === 'pending' && !!uploadFilesImmediately)
})

const progress = computed(() => file.value instanceof FileModel
  ? file.value.uploadProgress
  : 100)

// A thumbnail for images: the local file until it is uploaded, then the stored one
const localImageUrl = useObjectUrl(() => {
  return isImage.value && file.value instanceof FileModel
    ? file.value.file
    : undefined
})

const thumbnailUrl = computed(() => {
  if (!isImage.value) {
    return undefined
  }

  return file.value instanceof FileModel
    ? localImageUrl.value
    : getLocalImageUrl((file.value as IFile)?.path)
})

const ICON_BY_TYPE: Array<[RegExp, string]> = [
  [/pdf$/, 'i-vscode-icons:file-type-pdf2'],
  [/(spreadsheet|excel|csv)/, 'i-vscode-icons:file-type-excel'],
  [/(wordprocessing|msword)/, 'i-vscode-icons:file-type-word'],
  [/(presentation|powerpoint)/, 'i-vscode-icons:file-type-powerpoint'],
  [/(zip|compressed|tar|rar)/, 'i-hugeicons:zip-01'],
  [/^video\//, 'i-lucide:file-video'],
  [/^audio\//, 'i-lucide:file-audio'],
  [/(json|javascript|typescript|xml|html)/, 'i-lucide:file-code'],
  [/^text\//, 'i-lucide:file-text'],
]

const icon = computed(() => {
  return ICON_BY_TYPE.find(([pattern]) => pattern.test(fileType.value))?.[1] ?? 'i-lucide:file'
})

const downloadUrl = computedAsync(async () => {
  const path = file.value instanceof FileModel
    ? file.value.path
    : (file.value as IFile | undefined)?.path

  if (!path) {
    return
  }

  return await handleDownloadFile({ name: fileName.value, path }, { returnUrlOnly: true })
})
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="wysiwyg-file"
    :data-state="file ? uploadState : 'removed'"
    data-drag-handle
  >
    <template v-if="file">
      <img
        v-if="thumbnailUrl"
        :src="thumbnailUrl"
        alt=""
        class="wysiwyg-file__thumbnail"
      >

      <span
        v-else
        class="wysiwyg-file__icon"
        :class="isBusy ? 'i-lucide:loader-circle wysiwyg-file__icon--spin' : icon"
      />

      <a
        v-if="downloadUrl"
        :href="downloadUrl"
        target="_blank"
        rel="noopener noreferrer"
        download
        class="wysiwyg-file__name"
        :title="fileName"
        @click.stop
      >{{ fileName }}</a>

      <span
        v-else
        class="wysiwyg-file__name"
        :title="fileName"
      >{{ fileName }}</span>

      <span
        v-if="uploadState === 'failed'"
        class="wysiwyg-file__meta wysiwyg-file__meta--error"
      >
        {{ $t('file.uploadFailed') }}
      </span>

      <span
        v-else
        class="wysiwyg-file__meta"
      >
        {{ size }}
      </span>

      <button
        v-if="uploadState === 'failed' && isEditable"
        type="button"
        class="wysiwyg-file__action"
        :aria-label="$t('table.retry')"
        @mousedown.prevent
        @click.stop="startUpload"
      >
        <span class="i-lucide:rotate-ccw" />
      </button>

      <button
        v-if="isEditable"
        type="button"
        class="wysiwyg-file__action"
        :aria-label="$t('file.remove')"
        @mousedown.prevent
        @click.stop="handleRemove"
      >
        <span class="i-lucide:x" />
      </button>

      <span
        v-if="isBusy"
        class="wysiwyg-file__progress"
        :style="{ transform: `scaleX(${progress / 100})` }"
      />
    </template>

    <template v-else>
      <span class="wysiwyg-file__icon i-lucide:file-x" />

      <span
        class="wysiwyg-file__name"
        :title="fileName"
      >{{ fileName }}</span>

      <span class="wysiwyg-file__meta wysiwyg-file__meta--error">
        {{ $t('wysiwyg.fileDeleted') }}
      </span>
    </template>
  </NodeViewWrapper>
</template>

<style lang="scss" scoped>
// A one-line chip that sits in the text like a mention
.wysiwyg-file {
  position: relative;
  display: inline-flex;
  max-width: min(100%, calc(var(--spacing) * 80));
  align-items: center;
  gap: calc(var(--spacing) * 1.5);
  overflow: hidden;
  margin-inline: 1px;
  border: 1px solid var(--color-line);
  border-radius: var(--radius-custom);
  background-color: var(--color-surface-muted);
  padding: 0 calc(var(--spacing) * 0.5) 0 calc(var(--spacing) * 1.5);
  vertical-align: bottom;
  font-size: var(--text-sm);
  line-height: calc(var(--spacing) * 5.5);
  cursor: default;

  &__icon {
    flex-shrink: 0;
    width: calc(var(--spacing) * 4);
    height: calc(var(--spacing) * 4);
    color: var(--color-muted);
  }

  &__thumbnail {
    flex-shrink: 0;
    width: calc(var(--spacing) * 4.5);
    height: calc(var(--spacing) * 4.5);
    border-radius: calc(var(--radius-custom) / 2);
    object-fit: cover;
  }

  &__name {
    min-width: 0;
    overflow: hidden;
    color: var(--color-ink);
    font-weight: var(--font-weight-medium);
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  a.wysiwyg-file__name:hover {
    text-decoration: underline;
  }

  &__meta {
    flex-shrink: 0;
    color: var(--color-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;

    &--error {
      color: var(--color-negative);
    }
  }

  &__action {
    display: grid;
    flex-shrink: 0;
    width: calc(var(--spacing) * 4.5);
    height: calc(var(--spacing) * 4.5);
    place-items: center;
    border-radius: calc(var(--radius-custom) / 2);
    color: var(--color-muted);
    cursor: pointer;

    &:hover {
      background-color: color-mix(in oklab, var(--color-ink) 8%, transparent);
      color: var(--color-ink);
    }

    > span {
      width: calc(var(--spacing) * 3.5);
      height: calc(var(--spacing) * 3.5);
    }
  }

  // Upload progress along the bottom edge
  &__progress {
    position: absolute;
    bottom: 0px;
    left: 0px;
    width: 100%;
    height: 1px;
    background-color: var(--color-primary);
    transform-origin: left;
    transition: transform 200ms;
  }

  &__icon--spin {
    animation: wysiwyg-file-spin 900ms linear infinite;
  }

  &[data-state='uploading'],
  &[data-state='pending'] {
    .wysiwyg-file__name {
      color: var(--color-muted);
    }

    .wysiwyg-file__thumbnail {
      opacity: 0.5;
    }
  }

  &[data-state='failed'],
  &[data-state='removed'] {
    border-style: dashed;
    border-color: color-mix(in oklab, var(--color-negative) 50%, var(--color-line));
  }

  &.ProseMirror-selectednode {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }
}

@keyframes wysiwyg-file-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
