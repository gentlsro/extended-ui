<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'

import { useWysiwygStore } from '../stores/wysiwyg.store'
import {
  applyUploadedImageSrc,
  registerWysiwygImageUpload,
  uploadWysiwygImage,
  wysiwygImageUploads,
} from '../functions/insert-file-image'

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
  const filePath = file.value && file.value instanceof FileModel ? file.value.path : undefined

  editor.value.state.doc.descendants(node => {
    if (node.type.name === 'wysiwygFile') {
      const matchesPath = filePath && node.attrs.filepath === filePath

      if (matchesPath) {
        count++
      }
    }
  })

  return count
}

const size = computed(() => {
  const width = props.node.attrs.width
  const height = props.node.attrs.height

  return { width, height }
})

const float = computed(() => {
  const float = props.node.attrs.float

  return float ?? 'none'
})

const objectFit = computed(() => {
  return props.node.attrs.objectFit
})

const file = computed(() => {
  const src = props.node.attrs.src

  if (!src) {
    return undefined
  }

  return files.value?.find(f => {
    if (f instanceof FileModel) {
      return f.customData?.uuid === src
    }

    if ('path' in f) {
      return f.path === src
    }

    return undefined
  })
})

// An inline image being uploaded shows the local file and its progress
const upload = computed(() => {
  const dataId = props.node.attrs.dataId

  return dataId
    ? wysiwygImageUploads.get(dataId)
    : undefined
})

const uploadState = computed(() => {
  const _file = upload.value?.file

  if (!_file || upload.value?.uploadedSrc) {
    return undefined
  }

  return _file.hasError ? 'failed' : 'uploading'
})

const uploadProgress = computed(() => upload.value?.file.uploadProgress ?? 0)

// Undo/redo can bring back the node from before its upload finished
watchEffect(() => {
  const uploadedSrc = upload.value?.uploadedSrc

  if (uploadedSrc && !props.node.attrs.src) {
    applyUploadedImageSrc(editor.value, props.node.attrs.dataId, uploadedSrc)
  }
})

function retryUpload() {
  uploadWysiwygImage(props.node.attrs.dataId, () => useWysiwygStore())
}

const fileSrc = computed(() => {
  const src = props.node.attrs.src

  if (src) {
    return src
  }

  if (upload.value) {
    return upload.value.uploadedSrc ?? upload.value.previewUrl
  }

  if (file.value instanceof FileModel) {
    return URL.createObjectURL(file.value.file)
  } else if (file.value && 'path' in file.value) {
    return getLocalImageUrl(file.value.path)
  }

  return undefined
})

// Preview: zooming and drawing on the image; it carries Swiper, so it is loaded the first time it is opened
const isPreviewOpen = ref(false)
const isPreviewRequested = ref(false)
const isEditable = computed(() => !!editor.value?.isEditable)

function openPreview() {
  if (!fileSrc.value) {
    return
  }

  isPreviewRequested.value = true
  isPreviewOpen.value = true
}

// Drawing: the drawn image replaces the shown one, which is kept (the first one, across several drawings) to go back to
const canRevertDrawing = computed(() => !!props.node.attrs.originalSrc)

async function handleDrawSave(dataUrl: string) {
  const originalSrc = props.node.attrs.originalSrc ?? props.node.attrs.src

  if (!modifiers.value?.uploadFilesImmediately) {
    props.updateAttributes({ src: dataUrl, originalSrc })

    return
  }

  // Uploaded like a dropped image, so the drawing does not go in the model as a data URL
  const blob = await (await fetch(dataUrl)).blob()
  const name = `${(props.node.attrs.alt || 'image').replace(/\.\w+$/, '')}-drawing.png`
  const { dataId } = registerWysiwygImageUpload(new File([blob], name, { type: blob.type || 'image/png' }))

  props.updateAttributes({ src: '', dataId, originalSrc })
  uploadWysiwygImage(dataId, () => useWysiwygStore())
}

function revertDrawing() {
  props.updateAttributes({ src: props.node.attrs.originalSrc, originalSrc: null })
}

const isImageOptionsOpen = ref(false)

const objectFitOptions = [
  { label: 'Cover', id: 'cover' },
  { label: 'Contain', id: 'contain' },
  { label: 'Fill', id: 'fill' },
  { label: 'None', id: 'none' },
  { label: 'Scale Down', id: 'scale-down' },
]

// The image stays selected, so its menu stays open for the next change
function setFloat(float: string) {
  const pos = props.getPos()

  if (typeof pos !== 'number') {
    return
  }

  props.editor.chain()
    .command(({ tr }) => {
      tr.setNodeMarkup(pos, undefined, {
        ...props.node.attrs,
        float: float === 'none'
          ? null
          : float,
      })

      return true
    })
    .setNodeSelection(pos)
    .run()
}

function setObjectFit(objectFit: string | null) {
  props.updateAttributes({ objectFit })
}

let isResizing = false
let startX = 0
let startY = 0
let startWidth = 0
let startHeight = 0

function onMousedown(event: MouseEvent) {
  isResizing = true
  startX = event.clientX
  startY = event.clientY
  startWidth = Number.parseFloat(props.node.attrs.width)
  startHeight = Number.parseFloat(props.node.attrs.height)

  document.addEventListener('mousemove', onMousemove)
  document.addEventListener('mouseup', onMouseup)
}

function onMousemove(event: MouseEvent) {
  if (!isResizing) {
    return
  }

  const deltaX = event.clientX - startX
  const deltaY = event.clientY - startY

  requestAnimationFrame(() => {
    props.updateAttributes({
      width: startWidth + deltaX,
      height: startHeight + deltaY,
    })
  })
}

function onMouseup() {
  isResizing = false

  document.removeEventListener('mousemove', onMousemove)
  document.removeEventListener('mouseup', onMouseup)
}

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
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="wysiwyg-image-wrapper"
    :style="{ float }"
    :data-upload-state="uploadState"
  >
    <img
      :data-id="node.attrs.dataId"
      :data-object-fit="node.attrs.objectFit"
      :width="size.width"
      :height="size.height"
      :alt="node.attrs.alt"
      :src="fileSrc"
      :style="[node.attrs.style, { objectFit }]"
      class="wysiwyg-image"
      draggable="false"
      @dblclick.stop.prevent="openPreview()"
    >

    <!-- Upload: a thin bar while it runs, a way out when it fails -->
    <span
      v-if="uploadState === 'uploading'"
      class="wysiwyg-image__progress"
      role="progressbar"
      :aria-valuenow="uploadProgress"
      aria-valuemin="0"
      aria-valuemax="100"
      :style="{ transform: `scaleX(${Math.max(uploadProgress, 8) / 100})` }"
    />

    <span
      v-else-if="uploadState === 'failed'"
      class="wysiwyg-image__failed"
      role="alert"
    >
      <span class="sr-only">{{ $t('file.uploadFailed') }}</span>

      <!-- Icons only: it has to fit on small images too -->
      <Btn
        size="xs"
        icon="i-lucide:rotate-cw"
        :tooltip="{ label: `${$t('file.uploadFailed')}: ${$t('table.retry')}` }"
        @mousedown.stop.prevent
        @click.stop.prevent="retryUpload"
      />

      <Btn
        size="xs"
        icon="i-lucide:x"
        :tooltip="{ label: $t('file.remove') }"
        @mousedown.stop.prevent
        @click.stop.prevent="deleteNode()"
      />
    </span>

    <Btn
      class="zoom-btn"
      icon="i-mingcute:fullscreen-line"
      size="xs"
      round
      :aria-label="$t('imageZoom.open')"
      :tooltip="{ label: $t('imageZoom.open') }"
      @mousedown.stop.prevent
      @click.stop.prevent="openPreview()"
    />

    <LazyImageZoomPreview
      v-if="isPreviewRequested"
      v-model="isPreviewOpen"
      :src="fileSrc ?? ''"
      :alt="node.attrs.alt"
      :editable="isEditable"
      @save="handleDrawSave"
    />

    <div
      class="float-menu"
      :class="{ 'is-open': isImageOptionsOpen }"
    >
      <Btn
        size="xs"
        icon="i-material-symbols:format-image-left-rounded"
        :ripple="false"
        :class="{ 'is-active': float === 'left' }"
        :aria-label="$t('wysiwyg.imageFloatLeft')"
        :tooltip="{ label: $t('wysiwyg.imageFloatLeft') }"
        data-testid="wysiwyg-image-float-left"
        @mousedown.stop.prevent="setFloat('left')"
      />

      <Btn
        size="xs"
        icon="i-material-symbols:format-image-inline-left-rounded"
        :ripple="false"
        :class="{ 'is-active': float === 'none' }"
        :aria-label="$t('wysiwyg.imageInline')"
        :tooltip="{ label: $t('wysiwyg.imageInline') }"
        data-testid="wysiwyg-image-float-none"
        @mousedown.stop.prevent="setFloat('none')"
      />

      <Btn
        size="xs"
        icon="i-material-symbols:format-image-right-rounded"
        :ripple="false"
        :class="{ 'is-active': float === 'right' }"
        :aria-label="$t('wysiwyg.imageFloatRight')"
        :tooltip="{ label: $t('wysiwyg.imageFloatRight') }"
        data-testid="wysiwyg-image-float-right"
        @mousedown.stop.prevent="setFloat('right')"
      />

      <Separator vertical />

      <!-- Back to the image before it was drawn on -->
      <template v-if="canRevertDrawing">
        <Btn
          size="xs"
          icon="i-lucide:image-off"
          :ripple="false"
          :aria-label="$t('imageDraw.revert')"
          :tooltip="{ label: $t('imageDraw.revert') }"
          data-testid="wysiwyg-image-draw-revert"
          @mousedown.stop.prevent="revertDrawing"
        />

        <Separator vertical />
      </template>

      <Menu
        @before-hide="isImageOptionsOpen = false"
        @before-show="isImageOptionsOpen = true"
      >
        <template #trigger="{ props: triggerProps }">
          <Btn
            size="xs"
            icon="i-iconoir:position"
            v-bind="triggerProps"
            @mousedown.stop.prevent
          />
        </template>

        <Btn
          v-for="option in objectFitOptions"
          :key="option.id"
          :label="option.label"
          :value="option.id"
          size="xm"
          :class="{ 'is-active': objectFit === option.id }"
          @click="setObjectFit(option.id)"
        />

        <Separator />
        <Btn
          size="xm"
          :label="$t('general.reset')"
          @click="setObjectFit(null)"
        />
      </Menu>
    </div>

    <div class="resize-handle">
      <div
        class="i-si:northwest-southeast-fill text-black dark:text-white"
        @mousedown.stop.prevent="onMousedown"
      />
    </div>
  </NodeViewWrapper>
</template>

<style lang="scss" scoped>
@use '#layers/ui/app/css/hover-on-desktop-mixin.scss' as hover;

.wysiwyg-image-wrapper {
  position: relative;
  display: inline-block;
  cursor: default;
  border-radius: var(--radius-custom);
  padding: var(--spacing);

  .wysiwyg-image {
    display: block;
    height: auto;
    max-width: 100%;

    width: attr(width px);
    height: attr(height px);
  }

  &[data-upload-state] .wysiwyg-image {
    opacity: 0.6;
    transition: opacity 0.2s;
  }

  .wysiwyg-image__progress {
    position: absolute;
    left: var(--spacing);
    right: var(--spacing);
    bottom: var(--spacing);
    height: 2px;
    background: var(--color-primary);
    transform-origin: left;
    transition: transform 0.2s ease-out;
  }

  .wysiwyg-image__failed {
    position: absolute;
    inset: var(--spacing);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--spacing);
    border: 1px dashed var(--color-negative);
    border-radius: inherit;
    background: color-mix(in oklab, var(--color-surface) 70%, transparent);
    color: var(--color-negative);
  }

  &.ProseMirror-selectednode {
    outline-style: solid;
    outline-width: 1px;
    outline-color: var(--color-secondary-ink);

    .float-menu {
      display: flex;
    }
  }

  .resize-handle {
    position: absolute;
    right: calc(var(--spacing) * 1.5);
    bottom: calc(var(--spacing) * 1.5);
    z-index: 1;
    display: none;
    cursor: se-resize;
    border-radius: var(--radius-custom);
    background-color: color-mix(in srgb, #fff 60%, transparent);
    @supports (color: color-mix(in lab, red, red)) {
      background-color: color-mix(in oklab, var(--color-white) 60%, transparent);
    }
    &:where(.dark, .dark *) {
      background-color: color-mix(in srgb, #000 60%, transparent);
      @supports (color: color-mix(in lab, red, red)) {
        background-color: color-mix(in oklab, var(--color-black) 60%, transparent);
      }
    }
  }

  .zoom-btn {
    position: absolute;
    top: calc(var(--spacing) * 2);
    right: calc(var(--spacing) * 2);
    z-index: 1;
    display: none !important;
    background-color: color-mix(in srgb, #fff 80%, transparent);
    @supports (color: color-mix(in lab, red, red)) {
      background-color: color-mix(in oklab, var(--color-white) 80%, transparent);
    }
    &:where(.dark, .dark *) {
      background-color: color-mix(in srgb, #000 80%, transparent);
      @supports (color: color-mix(in lab, red, red)) {
        background-color: color-mix(in oklab, var(--color-black) 80%, transparent);
      }
    }
  }

  .float-menu {
    position: absolute;
    top: calc(var(--spacing) * 2);
    left: calc(1 / 2 * 100%);
    z-index: 1;
    display: none;
    --tw-translate-x: calc(calc(1 / 2 * 100%) * -1);
    translate: var(--tw-translate-x) var(--tw-translate-y);
    gap: 1px;
    border-radius: var(--radius-custom);
    background-color: color-mix(in srgb, #fff 90%, transparent);
    @supports (color: color-mix(in lab, red, red)) {
      background-color: color-mix(in oklab, var(--color-white) 90%, transparent);
    }
    --tw-backdrop-blur: blur(3px);
    -webkit-backdrop-filter: var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,)
      var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,)
      var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);
    backdrop-filter: var(--tw-backdrop-blur,) var(--tw-backdrop-brightness,) var(--tw-backdrop-contrast,)
      var(--tw-backdrop-grayscale,) var(--tw-backdrop-hue-rotate,) var(--tw-backdrop-invert,)
      var(--tw-backdrop-opacity,) var(--tw-backdrop-saturate,) var(--tw-backdrop-sepia,);
    &:where(.dark, .dark *) {
      background-color: color-mix(in srgb, #000 90%, transparent);
      @supports (color: color-mix(in lab, red, red)) {
        background-color: color-mix(in oklab, var(--color-black) 90%, transparent);
      }
    }

    .is-active {
      background-color: var(--color-primary);
      color: var(--color-white);
    }

    &.is-open {
      display: flex;
    }
  }

  @include hover.on-desktop {
    .resize-handle {
      display: block;
    }

    .zoom-btn {
      display: flex !important;
    }
  }
}

.is-active {
  background-color: var(--color-primary);
  color: var(--color-white);
}
</style>
