<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'

import { useWysiwygStore } from '../stores/wysiwyg.store'
import {
  applyUploadedImageSrc,
  registerWysiwygImageUpload,
  uploadWysiwygImage,
  wysiwygImageUploads,
} from '../functions/wysiwyg-image-uploads'
import { isInlineSizeImage, wysiwygImageFloat } from '../functions/wysiwyg-image-layout'

const props = defineProps(nodeViewProps)
const { node } = props

// (taken in setup: event handlers cannot inject it)
const store = useWysiwygStore()
const { editor, files, modifiers } = store

// Utils
// Counts how many times a file is referenced in the editor
function countFileReferencesInEditor() {
  if (!editor.value) {
    return 0
  }

  let count = 0
  const filePath = file.value && file.value instanceof FileModel
    ? file.value.path
    : undefined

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

// Where the image sits, see `wysiwygImageFloat`: a small one (an icon) can sit in the line of text, a bigger one
// goes anywhere over the text (`free`, the text on both sides of it) or to a side
const float = computed(() => wysiwygImageFloat(props.node.attrs))
const canSitInLine = computed(() => isInlineSizeImage(props.node.attrs.height))

const layout = computed(() => {
  if (float.value === 'none') {
    return 'inline'
  }

  return float.value === 'free'
    ? 'free'
    : 'float'
})

// A free image is drawn over the text by the `freeWrap` extension, which sets `--free-left` and `--free-top`
const wrapperStyle = computed(() => {
  return float.value === 'left' || float.value === 'right'
    ? { float: float.value }
    : undefined
})

// The middle button: in the line of text for a small image, anywhere over the text for a bigger one
const middleLabel = computed(() => {
  return canSitInLine.value
    ? $t('wysiwyg.imageInline')
    : $t('wysiwyg.imageFree')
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

  // (a reverted drawing has its address back)
  if (!_file || props.node.attrs.src || upload.value?.uploadedSrc) {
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
  uploadWysiwygImage(props.node.attrs.dataId)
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
  const { dataId } = registerWysiwygImageUpload(
    new File([blob], name, { type: blob.type || 'image/png' }),
    () => store,
    props.node.attrs.src || upload.value?.previousSrc || originalSrc,
  )

  props.updateAttributes({ src: '', dataId, originalSrc })
  uploadWysiwygImage(dataId)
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

// Changes the image's attributes and keeps it selected, so its outline and menu stay
function setAttrs(attrs: Record<string, unknown>) {
  const pos = props.getPos()

  if (typeof pos !== 'number') {
    return
  }

  props.editor.chain()
    .command(({ tr }) => {
      tr.setNodeMarkup(pos, undefined, {
        ...props.node.attrs,
        ...attrs,
      })

      return true
    })
    .setNodeSelection(pos)
    .run()
}

// `none` is stored too: a bigger image with no setting wraps on the left, see `wysiwygImageFloat`. A free image
// starts in the middle of the text
function setFloat(float: string) {
  if (float === 'free') {
    setAttrs({ float, freeX: props.node.attrs.freeX ?? 0.5 })

    return
  }

  setAttrs({ float })
}

function setObjectFit(objectFit: string | null) {
  props.updateAttributes({ objectFit })
}

const MIN_IMAGE_SIZE = 48

let resize: { startX: number, startY: number, width: number, height: number, frame?: number } | null = null
const isResizing = ref(false)

// Resizes from the corner; the image keeps its proportions unless Shift is held
function onMousedown(event: MouseEvent) {
  const img = (event.currentTarget as Element).closest('.wysiwyg-image-wrapper')?.querySelector('img')
  const rect = img?.getBoundingClientRect()

  resize = {
    startX: event.clientX,
    startY: event.clientY,
    width: Number.parseFloat(props.node.attrs.width) || rect?.width || MIN_IMAGE_SIZE,
    height: Number.parseFloat(props.node.attrs.height) || rect?.height || MIN_IMAGE_SIZE,
  }
  isResizing.value = true

  document.addEventListener('mousemove', onMousemove)
  document.addEventListener('mouseup', onMouseup)
}

function onMousemove(event: MouseEvent) {
  if (!resize) {
    return
  }

  const { startX, startY, width, height } = resize
  const nextWidth = Math.max(MIN_IMAGE_SIZE, Math.round(width + event.clientX - startX))
  const nextHeight = event.shiftKey
    ? Math.max(MIN_IMAGE_SIZE, Math.round(height + event.clientY - startY))
    : Math.round(nextWidth * height / width)

  if (resize.frame) {
    cancelAnimationFrame(resize.frame)
  }

  resize.frame = requestAnimationFrame(() => {
    setAttrs({ width: nextWidth, height: nextHeight })
  })
}

function onMouseup() {
  resize = null
  isResizing.value = false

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
    getStore: () => store,
    isStillReferenced,
  })

  props.deleteNode()
}
</script>

<template>
  <NodeViewWrapper
    as="span"
    class="wysiwyg-image-wrapper"
    :data-resizing="isResizing || undefined"
    :data-layout="layout"
    :data-small="canSitInLine || undefined"
    :style="wrapperStyle"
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
      icon="i-lucide:maximize"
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
      data-no-drag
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
        :icon="canSitInLine ? 'i-material-symbols:format-image-break-left-rounded' : 'i-material-symbols:picture-in-picture-center-rounded'"
        :ripple="false"
        :class="{ 'is-active': float === 'none' || float === 'free' }"
        :aria-label="middleLabel"
        :tooltip="{ label: middleLabel }"
        data-testid="wysiwyg-image-float-none"
        @mousedown.stop.prevent="setFloat(canSitInLine ? 'none' : 'free')"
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
            icon="i-lucide:move"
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

    <div
      class="resize-handle"
      data-no-drag
    >
      <div
        class="i-lucide:move-diagonal-2 text-black dark:text-white"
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

  // In the line of text, its middle on the middle of the text
  &[data-layout='inline'] {
    vertical-align: middle;
  }

  // Over the text, where the `freeWrap` extension puts it; the text goes around it through gaps in its lines
  &[data-layout='free'] {
    position: absolute;
    z-index: 1;
    // Its own width: placed near the right edge it would otherwise shrink to the room left of it
    width: max-content;
    left: var(--free-left, auto);
    top: var(--free-top, auto);
  }

  // A small image in the line of text: its menu sits above it instead of covering it
  &[data-layout='inline'][data-small] {
    .float-menu {
      top: auto;
      bottom: calc(100% + var(--spacing));
    }
  }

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

  // While resizing only the handle shows, and the cursor stays the resize cursor. A data attribute, not a
  // class: ProseMirror sets the selected class on this element, and a class binding would overwrite it
  &[data-resizing] {
    cursor: se-resize;

    .float-menu,
    .zoom-btn {
      display: none !important;
    }

    .resize-handle {
      display: block;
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

    // No room for it on a small image in the line of text
    &[data-layout='inline'][data-small] .zoom-btn {
      display: none !important;
    }
  }
}

.is-active {
  background-color: var(--color-primary);
  color: var(--color-white);
}
</style>
