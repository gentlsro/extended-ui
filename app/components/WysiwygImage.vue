<script setup lang="ts">
import { nodeViewProps, NodeViewWrapper } from '@tiptap/vue-3'

// Store
import { useWysiwygStore } from '../stores/wysiwyg.store'

const props = defineProps(nodeViewProps)
const { node } = props

// Store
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

// Layout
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

const fileSrc = computed(() => {
  const src = props.node.attrs.src

  if (src) {
    return src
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

function handleDrawSave(dataUrl: string) {
  props.updateAttributes({
    src: dataUrl,
    originalSrc: props.node.attrs.originalSrc ?? props.node.attrs.src,
  })
}

function revertDrawing() {
  props.updateAttributes({ src: props.node.attrs.originalSrc, originalSrc: null })
}

// Image options
const isImageOptionsOpen = ref(false)

const objectFitOptions = [
  { label: 'Cover', id: 'cover' },
  { label: 'Contain', id: 'contain' },
  { label: 'Fill', id: 'fill' },
  { label: 'None', id: 'none' },
  { label: 'Scale Down', id: 'scale-down' },
]

function setFloat(float: string) {
  if (float === 'none') {
    props.updateAttributes({ float: null })
  } else {
    props.updateAttributes({ float })
  }
}

function setObjectFit(objectFit: string | null) {
  props.updateAttributes({ objectFit })
}

// Resizing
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
    data-drag-handle
    :style="{ float }"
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
      @dblclick.stop.prevent="openPreview()"
    >

    <!-- Zoom -->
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

    <!-- Image options -->
    <div
      class="float-menu"
      :class="{ 'is-open': isImageOptionsOpen }"
    >
      <!-- Float -->
      <Btn
        size="xs"
        icon="i-material-symbols:format-align-left-rounded"
        :ripple="false"
        :class="{ 'is-active': float === 'left' }"
        @mousedown.stop.prevent="setFloat('left')"
      />

      <Btn
        size="xs"
        icon="i-material-symbols:format-align-center-rounded"
        :ripple="false"
        :class="{ 'is-active': float === 'none' }"
        @mousedown.stop.prevent="setFloat('none')"
      />

      <Btn
        size="xs"
        icon="i-material-symbols:format-align-right-rounded"
        :ripple="false"
        :class="{ 'is-active': float === 'right' }"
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

      <Btn
        size="xs"
        icon="i-iconoir:position"
        @mousedown.stop.prevent
      >
        <Menu
          @before-hide="isImageOptionsOpen = false"
          @before-show="isImageOptionsOpen = true"
        >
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
      </Btn>
    </div>

    <!-- Resize -->
    <div class="resize-handle">
      <div
        class="i-si:northwest-southeast-fill color-black dark:color-white"
        @mousedown.stop.prevent="onMousedown"
      />
    </div>
  </NodeViewWrapper>
</template>

<style lang="scss" scoped>
@use '#layers/ui/app/css/hover-on-desktop-mixin.scss' as hover;

.wysiwyg-image-wrapper {
  @apply relative p-1 inline-block cursor-default rounded-custom;

  .wysiwyg-image {
    @apply block max-w-full h-auto;

    width: attr(width px);
    height: attr(height px);
  }

  &.ProseMirror-selectednode {
    @apply outline outline-1 outline-secondary;

    .float-menu {
      @apply flex;
    }
  }

  .resize-handle {
    @apply absolute hidden cursor-se-resize z-1 bottom-1.5 right-1.5
      bg-white/60 dark:bg-black/60 rounded-custom;
  }

  .zoom-btn {
    @apply absolute hidden! z-1 top-2 right-2 bg-white/80 dark:bg-black/80;
  }

  .float-menu {
    @apply absolute hidden top-2 left-1/2 -translate-x-1/2 z-1 gap-px
      bg-white/90 dark:bg-black/90 rounded-custom backdrop-blur-3px;

    .is-active {
      @apply bg-primary color-white;
    }

    &.is-open {
      @apply flex;
    }
  }

  @include hover.on-desktop {
    .resize-handle {
      @apply block;
    }

    .zoom-btn {
      @apply flex!;
    }
  }
}

.is-active {
  @apply bg-primary color-white;
}
</style>
