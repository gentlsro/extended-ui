<script setup lang="ts">
type IProps = {
  item: IItem
  selected?: boolean
}

defineProps<IProps>()

function handlePointerUp(_ev: PointerEvent) {
  // This might be necesssary for `multiDrag`
  // const isDragging = !!document.querySelector('.dnd-item.drag')

  // if (!isDragging) {
  //   _ev.preventDefault()
  //   _ev.stopPropagation()
  // }
}
</script>

<template>
  <div
    class="dnd-item"
    :class="{ 'dnd-item--selected': selected }"
    v-bind="{ '.getItem': () => item }"
    @pointerup="handlePointerUp"
  >
    <slot>
      {{ item }}
    </slot>
  </div>
</template>

<style lang="scss" scoped>
.dnd-item {
  position: relative;

  &.is-intermediate {
    > * {
      border-radius: var(--radius-custom);
      outline-width: 1px;
      outline-style: solid;
      outline-width: 2px;
      outline-offset: 2px;
      outline-color: color-mix(in srgb, oklch(55.1% 0.027 264.364) 85%, transparent);
      @supports (color: color-mix(in lab, red, red)) {
        outline-color: color-mix(in oklab, var(--color-gray-500) 85%, transparent);
      }
      outline-style: dashed;
    }
  }

  &--selected {
    > * {
      outline-style: solid;
      outline-width: 1px;
      outline-color: color-mix(in srgb, oklch(62.3% 0.214 259.815) 85%, transparent);
      @supports (color: color-mix(in lab, red, red)) {
        outline-color: color-mix(in oklab, var(--color-blue-500) 85%, transparent);
      }
      outline-style: dashed;
    }
  }
}
</style>
