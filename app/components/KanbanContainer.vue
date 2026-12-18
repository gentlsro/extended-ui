<script setup lang="ts">
import Sortable from '../constants/kanban-sortable'

import type { IKanbanContainerProps } from '../types/kanban-container-props.type'
import type { IKanbanContainerEmits } from '../types/kanban-container-emits.type'

import { useKanbanContainer } from '../composables/useKanbanContainer'

const props = withDefaults(defineProps<IKanbanContainerProps>(), {
  itemKey: 'id',
  sortableOptions: () => ({}),
})

const emit = defineEmits<IKanbanContainerEmits>()

const {
  el,
  items,
  sortable,
  onStart,
  onEnd,
  move,
  refresh,
  revert,
} = useKanbanContainer(props, emit)

const isDisabled = defineModel('disabled', { default: false })

const itemIdsStrings = computed(() => {
  return items.value.map(item => get(item, props.itemKey)).join(',')
})

// Make sure to sync the `Sortable` instance items with the items data
watch(itemIdsStrings, () => {
  nextTick(() => refresh())
})

// Sync `disable` with Sortable
watch(isDisabled, isDisabled => {
  sortable.value?.option('disabled', isDisabled)
})

// Long lists drop the animation, see `animationMaxItems`
const animation = computed(() => {
  const isLong = !isNil(props.animationMaxItems) && items.value.length > props.animationMaxItems

  return isLong ? 0 : props.sortableOptions.animation
})

watch([sortable, animation], ([sortable, animation]) => {
  sortable?.option('animation', animation ?? 0)
})

onMounted(() => {
  const _el = el.value!

  sortable.value = new Sortable(_el, {
    disabled: isDisabled.value,
    scroll: false,
    revertOnSpill: false,
    delay: 75,
    delayOnTouchOnly: true,
    fallbackTolerance: 3,
    forceFallback: true,
    fallbackOnBody: true,

    ...props.sortableOptions,
    onStart,
    onEnd,
  })

  // Preserve the instance method exposed by the original revert plugin.
  Object.assign(sortable.value, { revertLastMove: revert })
})

defineExpose({
  refresh,
  revert,
  getElement: () => el.value,
  getSortableInstance: () => sortable.value,
})
</script>

<template>
  <div
    ref="el"
    class="dnd-container"
    :class="[ui?.contentClass, { 'is-disabled': disabled }, `direction--${direction}`]"
    :style="ui?.contentStyle"
    v-bind="{ '.move': move, '.refresh': refresh, '.revert': revert }"
  >
    <KanbanItem
      v-for="(item, index) in items"
      :key="get(item, itemKey)"
      :data-id="get(item, itemKey)"
      :item
      :selected="itemSelected?.(item)"
      :class="ui?.itemClass?.({ item, index, items })"
      :style="ui?.itemStyle?.({ item, index, items })"
    >
      <slot
        :item
        :index
      />
    </KanbanItem>
  </div>
</template>

<style lang="scss" scoped>
.is-disabled {
  opacity: 50%;
}

.dnd-container {
  &.direction--vertical {
    // @apply overflow-y-auto overflow-x-hidden;
  }

  &.direction--horizontal {
    // @apply overflow-y-hidden overflow-x-auto;
  }
}
</style>

<style lang="scss">
// The fallback clone follows the pointer with `pointer-events: none`, but a child that sets `pointer-events: auto`
// (a field's label) still takes the hit, so Sortable finds no item under the pointer and never moves the ghost
.sortable-fallback * {
  pointer-events: none !important;
}
</style>
