<script setup lang="ts">
/**
 * Full-screen image preview with Swiper zoom (buttons, wheel, pinch, double-tap); shared by the Wysiwyg
 * image and DynamicGrid's image zoom. It carries Swiper, so load it lazily (`LazyImageZoomPreview`)
 */
import type { Swiper as SwiperInstance } from 'swiper'
import { Zoom } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/vue'

import 'swiper/css'
import 'swiper/css/zoom'

type IProps = {
  src: string
  alt?: string
}

defineProps<IProps>()

const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 0.5

const isOpen = defineModel<boolean>({ default: false })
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
        'w-screen! h-[100dvh]! max-w-none! max-h-none! rounded-none! overflow-hidden!',
      ],
      contentClass: ({ defaults }) => [
        defaults.base,
        'p-0! overflow-hidden! overscroll-none',
      ],
      headerClass: () => `flex items-center gap-2 p-x-3 p-y-1 border-b border-b-truegray-2 dark:border-b-truegray-7 bg-white dark:bg-dark-950`,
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
          <div class="swiper-zoom-container">
            <img
              :src
              :alt
              class="image-preview__image"
              draggable="false"
            >
          </div>
        </SwiperSlide>
      </Swiper>

      <div
        class="image-preview__controls"
        @pointerdown.stop
        @click.stop
      >
        <Btn
          icon="i-mingcute:zoom-out-line"
          size="sm"
          round
          :disabled="!canZoomOut"
          :aria-label="$t('imageZoom.zoomOut')"
          :tooltip="{ label: $t('imageZoom.zoomOut') }"
          @click="zoomOut"
        />

        <Btn
          icon="i-bx:reset"
          size="sm"
          round
          :disabled="!canZoomOut"
          :aria-label="$t('imageZoom.resetZoom')"
          :tooltip="{ label: $t('imageZoom.resetZoom') }"
          @click="resetZoom"
        />

        <Btn
          icon="i-mingcute:zoom-in-line"
          size="sm"
          round
          :disabled="!canZoomIn"
          :aria-label="$t('imageZoom.zoomIn')"
          :tooltip="{ label: $t('imageZoom.zoomIn') }"
          @click="zoomIn"
        />
      </div>
    </div>
  </Dialog>
</template>

<style lang="scss" scoped>
.image-preview {
  @apply relative size-full overflow-hidden overscroll-none bg-black;
}

.image-preview__swiper {
  @apply size-full;
}

.image-preview__image {
  @apply block max-h-full max-w-full object-contain select-none;
}

.image-preview__controls {
  @apply absolute z-2 bottom-4 left-1/2 -translate-x-1/2
    flex items-center gap-2 p-2 rounded-custom bg-dark/70;
}
</style>
