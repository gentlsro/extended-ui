<script setup lang="ts">
// Types
import type { IKanbanContainerProps } from '../types/kanban-container-props.type'

// Store
import { useKanbanStore } from '../stores/kanban.store'

type IProps = {
  column: IItem
  items: IItem[]
  ui?: IKanbanContainerProps['ui']
  checkboxProps?: ICheckboxProps
}

defineProps<IProps>()

// Store
const kanbanStore = useKanbanStore()
const {
  itemKey,
  itemsByColumnId,
  selectionByKey,
  columnsConfig,
  selectionConfig,
} = storeToRefs(kanbanStore)

// Layout
const column = defineModel<IProps['column']>('column', { required: true })
const items = defineModel<IProps['items']>('items', { required: true })

const isReorderable = computed(() => {
  return typeof columnsConfig.value?.reorderable === 'function'
    ? columnsConfig.value.reorderable(column.value)
    : columnsConfig.value?.reorderable
})

const itemKeys = computed(() => {
  return items.value.map(item => kanbanStore.getItemKey(item, itemKey.value))
})

const selectionState = computed(() => {
  const isSomeSelected = itemKeys.value.some(rowKey => {
    return selectionByKey.value[rowKey]
  })

  if (!isSomeSelected) {
    return false
  }

  const isAllSelected = itemKeys.value.every(rowKey => {
    return selectionByKey.value[rowKey]
  })

  return isAllSelected ? true : null
})

const columnTitle = computed(() => {
  return typeof columnsConfig.value?.getLabel === 'function'
    ? columnsConfig.value.getLabel(column.value)
    : get(column.value, columnsConfig.value?.labelKey ?? 'name')
})

function handleSelection(value: boolean) {
  itemsByColumnId.value?.[column.value.id]?.forEach(item => {
    kanbanStore.toggleItemSelection({
      item,
      useSortableSelect: true,
      value,
    })
  })
}
</script>

<template>
  <div
    class="kanban-column__header"
    :class="[
      ui?.headerClass,
      selectionConfig?.enabled ? 'gap-1' : 'gap-2',
    ]"
    :style="ui?.headerStyle"
  >
    <!-- Reorder -->
    <div
      v-if="isReorderable"
      class="i-akar-icons:drag-vertical handle"
    />

    <!-- Selection -->
    <slot
      name="selection"
      :items
    >
      <Checkbox
        v-if="selectionConfig?.enabled"
        v-bind="checkboxProps"
        :model-value="selectionState"
        @update:model-value="handleSelection"
      />
    </slot>

    <!-- Title -->
    <slot>
      <h6 class="kanban-column__header-title truncate">
        {{ columnTitle }}
      </h6>

      <span class="text-xs p-l-2">
        ({{ items.length }})
      </span>
    </slot>

    <!-- Actions -->
    <slot
      name="actions"
      :column
      :items
    />
  </div>
</template>

<style lang="scss" scoped>
.kanban-column__header {
  @apply flex items-center p-1 font-semibold;

  .handle {
    @apply w-4 w-4 shrink-0 cursor-ew-resize;
  }
}
</style>
