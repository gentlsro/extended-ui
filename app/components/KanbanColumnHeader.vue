<script setup lang="ts">
import type { IKanbanContainerProps } from '../types/kanban-container-props.type'

import { useKanbanStore } from '../stores/kanban.store'

type IProps = {
  column: IItem
  items: IItem[]
  ui?: IKanbanContainerProps['ui']
  checkboxProps?: ICheckboxProps
}

defineProps<IProps>()

const kanbanStore = useKanbanStore()
const {
  itemKey,
  itemsByColumnId,
  selectionByKey,
  columnsConfig,
  selectionConfig,
} = storeToRefs(kanbanStore)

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
    <div
      v-if="isReorderable"
      class="i-akar-icons:drag-vertical handle"
    />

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

    <slot>
      <h6 class="kanban-column__header-title truncate">
        {{ columnTitle }}
      </h6>

      <span class="text-xs p-l-2">
        ({{ items.length }})
      </span>
    </slot>

    <slot
      name="actions"
      :column
      :items
    />
  </div>
</template>

<style lang="scss" scoped>
.kanban-column__header {
  display: flex;
  align-items: center;
  padding: var(--spacing);
  font-weight: var(--font-weight-semibold);

  .handle {
    width: calc(var(--spacing) * 4);
    flex-shrink: 0;
    cursor: ew-resize;
  }
}
</style>
