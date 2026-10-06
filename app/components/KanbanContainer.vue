<script setup lang="ts">
import Sortable from '../constants/kanban-sortable'

// Types
import type { IKanbanContainerProps } from '../types/kanban-container-props.type'
import type { IKanbanContainerEmits } from '../types/kanban-container-emits.type'

// Functions
import { useKanbanContainer } from '../composables/useKanbanContainer'

// Constants
import SortableRevertPlugin from '../constants/revert-last'

const props = withDefaults(defineProps<IKanbanContainerProps>(), {
  itemKey: 'id',
  sortableOptions: () => ({}),
})

defineEmits<IKanbanContainerEmits>()

// Utils
const {
  el,
  items,
  sortable,
  onStart,
  onEnd,
  move,
  refresh,
  revert,
} = useKanbanContainer(props)

// Layout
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
  const _el = unrefElement(el.value) as HTMLElement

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

  SortableRevertPlugin.attachTo(sortable.value)
})

defineExpose({
  refresh,
  revert,
  getSortableInstance: () => sortable.value,
})
</script>

<template>
  <div
    ref="el"
    class="dnd-container"
    :class="[ui?.contentClass, { 'is-disabled': disabled }, `direction--${direction}`]"
    :style="ui?.contentStyle"
    .move="move"
    .refresh="refresh"
    .revert="revert"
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
  @apply opacity-50;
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
