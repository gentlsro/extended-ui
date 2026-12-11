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

// Potentially upload the file once the node is mounted
onMounted(() => {
  nextTick(() => {
    if (file.value && file.value instanceof FileModel) {
      if (uploadFilesImmediately) {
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
    }
  })
})
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="wysiwyg-file"
  >
    <FilePreview2
      v-if="file"
      :file
      data-drag-handle
      :editable="isEditable"
      @remove="handleRemove"
    />

    <div
      v-else
      data-drag-handle
      class="file-removed"
    >
      <span
        class="text-xs text-negative"
      >
        [{{ $t('wysiwyg.fileDeleted') }}]
      </span>

      <span
        class="text-sm tracking-wide text-ca line-clamp-3"
      >
        {{ filePath?.split('/').at(-1) }}
      </span>
    </div>
  </NodeViewWrapper>
</template>

<style lang="scss" scoped>
.wysiwyg-file {
  margin-right: var(--spacing);
  display: inline-block;
  cursor: default;

  .file-removed {
    display: flex;
    max-width: calc(var(--spacing) * 52);
    flex-direction: column;
    flex-wrap: wrap;
    gap: var(--spacing);
    border-radius: var(--radius-custom);
    border-style: solid;
    border-width: 1px;
    border-style: dotted;
    border-color: light-dark(rgb(var(--color-border-rgb, 212 212 212)), rgb(var(--color-border-rgb, 82 82 82)));
    padding: calc(var(--spacing) * 2);
    overflow-wrap: anywhere;
  }

  &.ProseMirror-selectednode {
    border-radius: var(--radius-custom);
    outline-style: solid;
    outline-width: 1px;
    outline-offset: 2px;
    outline-color: var(--color-secondary-ink);
    outline-style: solid;
  }
}
</style>
