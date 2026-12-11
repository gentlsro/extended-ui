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

const columnColor = computed(() => {
  return typeof columnsConfig.value?.getColor === 'function'
    ? columnsConfig.value.getColor(column.value)
    : get(column.value, columnsConfig.value?.colorKey ?? 'color') as string | undefined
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
    :style="[columnColor ? { '--kanban-column-color': columnColor } : {}, ui?.headerStyle]"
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

      <span class="kanban-column__header-count">
        {{ items.length }}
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
  position: relative;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  padding: calc(var(--spacing) * 2) calc(var(--spacing) * 2) calc(var(--spacing) * 2.5) calc(var(--spacing) * 3);
  color: var(--color-ink);
  font-weight: var(--font-weight-semibold);

  // The column's accent: its own colour (`columnsConfig.colorKey`) or a neutral line
  &::after {
    position: absolute;
    right: calc(var(--spacing) * 2);
    bottom: 0px;
    left: calc(var(--spacing) * 2);
    height: 3px;
    border-radius: 0.25rem;
    background-color: var(--kanban-column-color, var(--color-line));
    content: '';
  }

  &-title {
    font-size: var(--text-sm);
  }

  &-count {
    flex-shrink: 0;
    min-width: calc(var(--spacing) * 5);
    border-radius: 9999px;
    background-color: var(--color-surface);
    padding-inline: calc(var(--spacing) * 1.5);
    color: var(--color-muted);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    font-weight: var(--font-weight-medium);
    line-height: calc(var(--spacing) * 5);
    text-align: center;
  }

  .handle {
    width: calc(var(--spacing) * 4);
    flex-shrink: 0;
    cursor: ew-resize;
  }
}
</style>
