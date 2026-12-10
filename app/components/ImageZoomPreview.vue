<script setup lang="ts">
/**
 * Full-screen image preview with Swiper zoom (buttons, wheel, pinch, double-tap); shared by the Wysiwyg
 * image and DynamicGrid's image zoom. An `editable` image can also be drawn on, zoomed in or not: the hand tool
 * pans and zooms, a drawing tool draws. It carries Swiper, so load it lazily (`LazyImageZoomPreview`)
 */
import type { Swiper as SwiperInstance } from 'swiper'
import { Zoom } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/vue'

import 'swiper/css'
import 'swiper/css/zoom'

import {
  getWysiwygImageDrawingFontSize,
  getWysiwygImageDrawingWidth,
  loadWysiwygImageForDrawing,
  renderWysiwygImageDrawing,
  WYSIWYG_IMAGE_DRAWING_COLORS,
  WYSIWYG_IMAGE_DRAWING_FONT,
} from '../functions/wysiwyg-image-drawing'
import type {
  IImageZoomPreviewTool,
  IWysiwygImageDrawingPoint,
  IWysiwygImageDrawingShape,
  IWysiwygImageDrawingTool,
} from '../functions/wysiwyg-image-drawing'

type IProps = {
  src: string
  alt?: string
  /** Offers drawing on the image; the drawn image comes back through `save` */
  editable?: boolean
}

const props = defineProps<IProps>()

const emits = defineEmits<{
  /** The drawn image as a PNG data URL */
  (e: 'save', dataUrl: string): void
}>()

const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 0.5

const isOpen = defineModel<boolean>({ default: false })

/** The hand pans and zooms; a drawing tool draws */
const tool = ref<IImageZoomPreviewTool>('move')
const isDrawTool = computed(() => props.editable && tool.value !== 'move')

const zoomScale = ref(MIN_ZOOM)
const swiper = shallowRef<SwiperInstance>()

const swiperModules = [Zoom]
const zoomOptions = {
  minRatio: MIN_ZOOM,
  maxRatio: MAX_ZOOM,
  toggle: true,
}

const canZoomIn = computed(() => zoomScale.value < MAX_ZOOM)
const canZoomOut = computed(() => zoomScale.value > MIN_ZOOM)

function setZoom(ratio: number) {
  const nextRatio = Math.min(Math.max(ratio, MIN_ZOOM), MAX_ZOOM)

  if (nextRatio === MIN_ZOOM) {
    swiper.value?.zoom?.out()
  } else {
    swiper.value?.zoom?.in(nextRatio)
  }
}

function zoomIn() {
  setZoom(zoomScale.value + ZOOM_STEP)
}

function zoomOut() {
  setZoom(zoomScale.value - ZOOM_STEP)
}

function resetZoom() {
  swiper.value?.zoom?.out()
  zoomScale.value = MIN_ZOOM
}

function handleHide() {
  resetZoom()
  swiper.value = undefined
  tool.value = 'move'
  typing.value = undefined
  shapes.value = []
  saveError.value = false
}

function handleZoomChange(_swiper: SwiperInstance, scale: number) {
  zoomScale.value = scale
}

const handleWheelZoom = useThrottleFn((deltaY: number) => {
  if (deltaY < 0) {
    zoomIn()
  } else if (deltaY > 0) {
    zoomOut()
  }
}, 100, true)

function handleWheel(event: WheelEvent) {
  event.preventDefault()
  event.stopPropagation()
  handleWheelZoom(event.deltaY)
}

// The image fitted into the preview; the drawing lies exactly over it, so both zoom together
const containerEl = useTemplateRef<HTMLElement>('containerEl')
const { width: containerWidth, height: containerHeight } = useElementSize(containerEl)
const naturalSize = shallowRef<{ width: number, height: number }>()

const fittedStyle = computed(() => {
  if (!naturalSize.value || !containerWidth.value || !containerHeight.value) {
    return
  }

  const { width, height } = naturalSize.value
  const ratio = Math.min(containerWidth.value / width, containerHeight.value / height, 1)

  return { width: `${width * ratio}px`, height: `${height * ratio}px` }
})

function handleImageLoad(event: Event) {
  const image = event.target as HTMLImageElement

  naturalSize.value = { width: image.naturalWidth, height: image.naturalHeight }
}

// A new image (a saved drawing) starts a new drawing
watch(() => props.src, () => {
  shapes.value = []
  naturalSize.value = undefined
})

const TOOLS: Array<{ id: IImageZoomPreviewTool, icon: string, labelKey: string }> = [
  { id: 'move', icon: 'i-lucide:hand', labelKey: 'imageDraw.move' },
  { id: 'pen', icon: 'i-lucide:pencil', labelKey: 'imageDraw.pen' },
  { id: 'arrow', icon: 'i-lucide:move-up-right', labelKey: 'imageDraw.arrow' },
  { id: 'rectangle', icon: 'i-lucide:square', labelKey: 'imageDraw.rectangle' },
  { id: 'text', icon: 'i-lucide:type', labelKey: 'imageDraw.text' },
]

const color = ref<string>(WYSIWYG_IMAGE_DRAWING_COLORS[0])

// Drawing: the strokes, in the image's own pixels, on a transparent canvas over the image
const canvasEl = useTemplateRef<HTMLCanvasElement>('canvasEl')
const shapes = shallowRef<IWysiwygImageDrawingShape[]>([])
const saveError = ref(false)
const isSaving = ref(false)
let drawing: IWysiwygImageDrawingShape | undefined

function render() {
  const canvas = canvasEl.value
  const ctx = canvas?.getContext('2d')

  if (!canvas || !ctx) {
    return
  }

  const pending = drawing ?? typingShape()

  renderWysiwygImageDrawing({ ctx, shapes: pending ? [...shapes.value, pending] : shapes.value })
}

// The canvas has the image's own size
watch(naturalSize, async size => {
  await nextTick()

  if (size && canvasEl.value) {
    canvasEl.value.width = size.width
    canvasEl.value.height = size.height
    render()
  }
})

/** The pointer in the image's own pixels; the canvas is shown fitted and zoomed */
function toImagePoint(event: PointerEvent): IWysiwygImageDrawingPoint {
  const canvas = canvasEl.value!
  const rect = canvas.getBoundingClientRect()

  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height,
  }
}

// A drawing tool keeps its presses from Swiper, so the image does not pan or zoom while drawing
function handlePointerDown(event: PointerEvent) {
  if (!isDrawTool.value || event.button !== 0 || !canvasEl.value?.width) {
    return
  }

  event.stopPropagation()

  if (tool.value === 'text') {
    startText(event)

    return
  }

  canvasEl.value.setPointerCapture(event.pointerId)
  drawing = {
    tool: tool.value as IWysiwygImageDrawingTool,
    color: color.value,
    width: getWysiwygImageDrawingWidth({ width: canvasEl.value.width, height: canvasEl.value.height }),
    points: [toImagePoint(event)],
  }
  render()
}

function handlePointerMove(event: PointerEvent) {
  if (!drawing) {
    return
  }

  event.stopPropagation()

  const point = toImagePoint(event)

  // A pen keeps every sample; an arrow or a rectangle only where it ends
  drawing.points = drawing.tool === 'pen' ? [...drawing.points, point] : [drawing.points[0]!, point]
  requestAnimationFrame(render)
}

function handlePointerUp(event: PointerEvent) {
  if (!drawing) {
    return
  }

  event.stopPropagation()
  shapes.value = [...shapes.value, drawing]
  drawing = undefined
  render()
}

// Text: typed in an invisible field where the image was clicked (only its caret shows), drawn on the canvas as it is
// typed, so it looks the same before and after it is placed
const textInputEl = useTemplateRef<HTMLInputElement>('textInputEl')
const typing = ref<{ point: IWysiwygImageDrawingPoint, value: string, color: string, width: number }>()

const typingStyle = computed(() => {
  const canvas = canvasEl.value

  if (!typing.value || !canvas?.width) {
    return
  }

  // In the fitted image's pixels; the zoom scales it like the rest
  const ratio = canvas.offsetWidth / canvas.width

  return {
    left: `${typing.value.point.x * ratio}px`,
    top: `${typing.value.point.y * ratio}px`,
    caretColor: typing.value.color,
    font: WYSIWYG_IMAGE_DRAWING_FONT.replace('{size}', String(getWysiwygImageDrawingFontSize(typing.value.width) * ratio)),
  }
})

async function startText(event: PointerEvent) {
  // Keeps the focus from moving to the page once the field is focused
  event.preventDefault()
  commitText()

  typing.value = {
    point: toImagePoint(event),
    value: '',
    color: color.value,
    width: getWysiwygImageDrawingWidth({ width: canvasEl.value!.width, height: canvasEl.value!.height }),
  }

  await nextTick()
  textInputEl.value?.focus()
}

function typingShape(): IWysiwygImageDrawingShape | undefined {
  const text = typing.value?.value.trim()

  if (!typing.value || !text) {
    return
  }

  return { tool: 'text', color: typing.value.color, width: typing.value.width, points: [typing.value.point], text }
}

watch(() => typing.value?.value, () => requestAnimationFrame(render))

function commitText() {
  const shape = typingShape()

  if (shape) {
    shapes.value = [...shapes.value, shape]
  }

  typing.value = undefined
  render()
}

function handleTextKeydown(event: KeyboardEvent) {
  // Escape drops the text, and nothing behind the preview hears it
  if (event.key === 'Escape') {
    event.stopPropagation()
    typing.value = undefined
    render()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    commitText()
  }
}

// Another tool or colour ends the text being typed
watch(tool, commitText)

function undo() {
  shapes.value = shapes.value.slice(0, -1)
  render()
}

function clear() {
  shapes.value = []
  render()
}

// Ctrl/Cmd+Z undoes the last shape, not the text behind the preview
useEventListener(window, 'keydown', (event: KeyboardEvent) => {
  if (!isOpen.value || !shapes.value.length || typing.value || event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey) {
    return
  }

  event.preventDefault()
  event.stopPropagation()
  undo()
}, { capture: true })

/** The image with the drawing on top, at the image's own size */
async function save() {
  commitText()
  isSaving.value = true
  saveError.value = false

  try {
    const image = await loadWysiwygImageForDrawing(props.src)
    const canvas = document.createElement('canvas')

    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    renderWysiwygImageDrawing({ ctx: canvas.getContext('2d')!, image, shapes: shapes.value })
    emits('save', canvas.toDataURL('image/png'))
    clear()
  } catch {
    // A remote image without CORS cannot be exported; the drawing stays
    saveError.value = true
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <Dialog
    v-model="isOpen"
    manual
    dense
    no-transition
    :title="$t('imageZoom.preview')"
    :ui="{
      dialogClass: ({ defaults }) => [
        defaults.all,
        'w-screen! h-[100dvh]! max-w-none! max-h-none! rounded-none! overflow-hidden! bg-dark-950! color-white!',
      ],
      contentClass: ({ defaults }) => [
        defaults.base,
        'p-0! overflow-hidden! overscroll-none',
      ],
      headerClass: () => `flex items-center gap-2 p-x-3 p-y-1 border-b border-b-truegray-7 bg-dark-950 color-white`,
    }"
    @hide="handleHide"
  >
    <div
      class="image-preview"
      @wheel="handleWheel"
    >
      <Swiper
        :modules="swiperModules"
        :zoom="zoomOptions"
        class="image-preview__swiper"
        @swiper="swiper = $event"
        @zoom-change="handleZoomChange"
      >
        <SwiperSlide>
          <div
            ref="containerEl"
            class="swiper-zoom-container"
          >
            <!-- Zoomed as one: the image and the drawing over it -->
            <div
              class="image-preview__target swiper-zoom-target"
              :style="fittedStyle"
            >
              <img
                :src
                :alt
                class="image-preview__image"
                draggable="false"
                @load="handleImageLoad"
              >

              <canvas
                v-if="editable"
                ref="canvasEl"
                class="image-preview__canvas"
                :class="{ 'is-drawing swiper-no-swiping': isDrawTool, 'is-text': tool === 'text' }"
                data-testid="image-drawing-canvas"
                @pointerdown="handlePointerDown"
                @pointermove="handlePointerMove"
                @pointerup="handlePointerUp"
                @pointercancel="handlePointerUp"
              />

              <input
                v-if="typing"
                ref="textInputEl"
                v-model="typing.value"
                class="image-preview__text swiper-no-swiping"
                :style="typingStyle"
                :size="Math.max(typing.value.length, 1)"
                data-testid="image-drawing-text"
                @pointerdown.stop
                @keydown="handleTextKeydown"
                @blur="commitText"
              >
            </div>
          </div>
        </SwiperSlide>
      </Swiper>

      <span
        v-if="saveError"
        class="image-preview__error"
      >
        {{ $t('imageDraw.saveError') }}
      </span>

      <div
        class="image-preview__controls"
        @pointerdown.stop
        @click.stop
      >
        <Btn
          icon="i-mingcute:zoom-out-line"
          size="sm"
          round
          class="text-white"
          disable-style="flat"
          :disabled="!canZoomOut"
          :aria-label="$t('imageZoom.zoomOut')"
          :tooltip="{ label: $t('imageZoom.zoomOut') }"
          @click="zoomOut"
        />

        <Btn
          icon="i-bx:reset"
          size="sm"
          round
          class="text-white"
          disable-style="flat"
          :disabled="!canZoomOut"
          :aria-label="$t('imageZoom.resetZoom')"
          :tooltip="{ label: $t('imageZoom.resetZoom') }"
          @click="resetZoom"
        />

        <Btn
          icon="i-mingcute:zoom-in-line"
          size="sm"
          round
          class="text-white"
          disable-style="flat"
          :disabled="!canZoomIn"
          :aria-label="$t('imageZoom.zoomIn')"
          :tooltip="{ label: $t('imageZoom.zoomIn') }"
          @click="zoomIn"
        />

        <template v-if="editable">
          <span class="image-preview__separator" />

          <Btn
            v-for="item in TOOLS"
            :key="item.id"
            size="sm"
            round
            class="text-white"
            :icon="item.icon"
            :class="{ 'is-active': tool === item.id }"
            :tooltip="{ label: $t(item.labelKey) }"
            :aria-label="$t(item.labelKey)"
            :data-testid="`image-drawing-tool-${item.id}`"
            @click="tool = item.id"
          />

          <template v-if="isDrawTool">
            <span class="image-preview__separator" />

            <button
              v-for="(item, idx) in WYSIWYG_IMAGE_DRAWING_COLORS"
              :key="item"
              type="button"
              class="image-preview__color"
              :class="{ 'is-active': color === item }"
              :style="{ backgroundColor: item }"
              :aria-label="item"
              :data-testid="`image-drawing-color-${idx}`"
              @click="color = item"
            />
          </template>

          <template v-if="shapes.length">
            <span class="image-preview__separator" />

            <Btn
              size="sm"
              round
              class="text-white"
              icon="i-lucide:undo-2"
              :tooltip="{ label: $t('imageDraw.undo') }"
              :aria-label="$t('imageDraw.undo')"
              data-testid="image-drawing-undo"
              @click="undo"
            />

            <Btn
              size="sm"
              round
              class="text-white"
              icon="i-lucide:eraser"
              :tooltip="{ label: $t('imageDraw.clear') }"
              :aria-label="$t('imageDraw.clear')"
              data-testid="image-drawing-clear"
              @click="clear"
            />

            <Btn
              size="sm"
              no-uppercase
              class="bg-primary text-white"
              :label="$t('general.save')"
              :loading="isSaving"
              data-testid="image-drawing-save"
              @click="save"
            />
          </template>
        </template>
      </div>
    </div>
  </Dialog>
</template>

<style lang="scss" scoped>
.image-preview {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  overscroll-behavior: none;
  background-color: var(--color-black);
}

.image-preview__swiper {
  width: 100%;
  height: 100%;
}

// Sized to the fitted image once it has loaded; until then the image sizes it
.image-preview__target {
  position: relative;
  max-height: 100%;
  max-width: 100%;
}

.image-preview__image {
  display: block;
  width: 100%;
  height: 100%;
  max-height: 100%;
  max-width: 100%;
  object-fit: contain;
  -webkit-user-select: none;
  user-select: none;
}

.image-preview__canvas {
  pointer-events: none;
  position: absolute;
  inset: 0px;
  width: 100%;
  height: 100%;

  &.is-drawing {
    pointer-events: auto;
    cursor: crosshair;
    touch-action: none;
  }

  &.is-text {
    cursor: text;
  }
}

// At the text's place, showing only its caret; the canvas shows the text
.image-preview__text {
  position: absolute;
  z-index: 1;
  margin: 0px;
  min-width: calc(var(--spacing) * 4);
  border-style: none;
  background-color: transparent;
  padding: 0px;
  line-height: 1;
  outline-style: none;

  color: transparent;
}

.image-preview__error {
  position: absolute;
  bottom: calc(var(--spacing) * 20);
  left: calc(1 / 2 * 100%);
  z-index: 2;
  --tw-translate-x: calc(calc(1 / 2 * 100%) * -1);
  translate: var(--tw-translate-x) var(--tw-translate-y);
  border-radius: var(--radius-custom);
  background-color: color-mix(in srgb, oklch(25.2% 0 0) 70%, transparent);
  @supports (color: color-mix(in lab, red, red)) {
    background-color: color-mix(in oklab, var(--color-dark) 70%, transparent);
  }
  padding-inline: calc(var(--spacing) * 3);
  padding-block: var(--spacing);
  font-size: calc(13 / 16 * 1rem);
  color: color-mix(in srgb, #fff 80%, transparent);
  @supports (color: color-mix(in lab, red, red)) {
    color: color-mix(in oklab, var(--color-white) 80%, transparent);
  }
}

.image-preview__controls {
  position: absolute;
  bottom: calc(var(--spacing) * 4);
  left: calc(1 / 2 * 100%);
  z-index: 2;
  display: flex;
  max-width: calc(100% - 2rem);
  --tw-translate-x: calc(calc(1 / 2 * 100%) * -1);
  translate: var(--tw-translate-x) var(--tw-translate-y);
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: calc(var(--spacing) * 2);
  border-radius: var(--radius-custom);
  background-color: color-mix(in srgb, oklch(25.2% 0 0) 70%, transparent);
  @supports (color: color-mix(in lab, red, red)) {
    background-color: color-mix(in oklab, var(--color-dark) 70%, transparent);
  }
  padding: calc(var(--spacing) * 2);

  // UnoCSS attributify matches the native `disabled` attribute with the light-mode `disabled` shortcut (`bg-light-300`).
  :deep(.btn.is-disabled) {
    background-color: transparent !important;
    color: var(--color-white) !important;
  }

  .is-active {
    background-color: rgb(var(--color-primary-rgb, 7 89 133));
    color: var(--color-white);
  }
}

.image-preview__separator {
  height: calc(var(--spacing) * 5);
  width: 1px;
  background-color: color-mix(in srgb, #fff 25%, transparent);
  @supports (color: color-mix(in lab, red, red)) {
    background-color: color-mix(in oklab, var(--color-white) 25%, transparent);
  }
}

// A light edge keeps the dark colour visible on the dark toolbar
.image-preview__color {
  height: calc(var(--spacing) * 6);
  width: calc(var(--spacing) * 6);
  cursor: pointer;
  border-radius: calc(infinity * 1px);
  border-style: solid;
  border-width: 1px;
  border-color: color-mix(in srgb, #fff 50%, transparent);
  @supports (color: color-mix(in lab, red, red)) {
    border-color: color-mix(in oklab, var(--color-white) 50%, transparent);
  }

  &.is-active {
    outline-style: solid;
    outline-width: 2px;
    outline-offset: 2px;
    outline-color: var(--color-white);
    outline-style: solid;
  }
}
</style>
