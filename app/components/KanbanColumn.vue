<script setup lang="ts">
import { klona } from 'klona/full'
import type { IKanbanContainerProps } from '../types/kanban-container-props.type'
import type { IKanbanProps } from '../types/kanban-props.type'
import type { IKanbanColumn } from '../types/kanban-column.type'

import { useKanbanStore } from '../stores/kanban.store'

type IProps = Pick<IKanbanProps, 'columnConfiguration'> & {
  column: IItem
}

const props = defineProps<IProps>()

const kanbanStore = useKanbanStore()
const {
  itemKey,
  positionGap,
  positionKey,
  draggedItem,
  disabledColumnIds,
  selectionByKey,
  columnKey,
  mapKeyOrFnc,
  itemsByColumnId,
  highestItemPosition,
} = storeToRefs(kanbanStore)

const containerEl = useTemplateRef('containerEl')
const column = toRef(props, 'column')

const isDisabled = computed(() => {
  const columnId = get(column.value, columnKey.value)

  return disabledColumnIds.value.includes(columnId)
})

function rank(item: IItem): number {
  const value = get(item, positionKey.value)

  return Number.isFinite(value)
    ? value
    : Infinity
}

const items = computed(() => {
  return (itemsByColumnId.value[get(column.value, columnKey.value)] ?? [])
    .toSorted((a, b) => {
      return rank(a) - rank(b)
        || String(get(a, itemKey.value)).localeCompare(String(get(b, itemKey.value)))
    })
})

// Defined once: a new function on every render would re-render each item of the column
function isItemSelected(item: IItem) {
  return !!selectionByKey.value[get(item, itemKey.value)]
}

const sortableOptions = computed(() => {
  return {
    ...props.columnConfiguration?.sortableOptions,
    group: 'kanban-rows',
    onStart: ev => {
      // @ts-expect-error DOM function
      draggedItem.value = ev?.item.getItem?.()

      props.columnConfiguration?.sortableOptions?.onStart?.(ev)
    },

    onEnd: async ev => {
      draggedItem.value = undefined

      return props.columnConfiguration?.sortableOptions?.onEnd?.(ev)
    },

    onCancel: ev => {
      draggedItem.value = undefined
      props.columnConfiguration?.sortableOptions?.onCancel?.(ev)
    },
  } as IKanbanContainerProps['sortableOptions']
})

function handleMoveItem(payload: {
  toIdx?: number
  item: IItem
  items: IItem[]
}) {
  const { toIdx, item, items: moved } = payload
  if (isNil(toIdx)) {
    return
  }

  const previous = toIdx > 0
    ? rank(moved[toIdx - 1]!)
    : -Infinity
  const next = toIdx + 1 < moved.length
    ? rank(moved[toIdx + 1]!)
    : Infinity
  const gap = positionGap.value > 0 && Number.isFinite(positionGap.value)
    ? positionGap.value
    : 1000

  let position: number
  if (toIdx === moved.length - 1) {
    position = (toIdx ? previous : highestItemPosition.value) + gap
  } else if (toIdx === 0) {
    position = next > 1
      ? Math.round(next / 2)
      : next - gap
  } else {
    position = Math.round((previous + next) / 2)
  }

  if (Number.isFinite(position) && previous < position && position < next) {
    setPosition(item, position)

    return
  }

  // No free integer between neighbours, or the host supplied invalid ranks.
  // Restore gaps in the destination column in the exact order requested.
  moved.forEach((row, index) => setPosition(row, (index + 1) * gap))
}

function setPosition(item: IItem, newPosition: number) {
  if (typeof mapKeyOrFnc.value === 'string') {
    set(item, positionKey.value, newPosition)
    set(item, mapKeyOrFnc.value, get(column.value, columnKey.value))
  } else {
    const updatedItem = mapKeyOrFnc.value.setter(klona(item), column.value, newPosition)
    Object.assign(item, updatedItem)
  }
}

defineExpose({
  getKanbanColumn: () => ({
    column: column.value,
    items: items.value,
    sortableInstance: containerEl.value?.getSortableInstance(),
  }) as IKanbanColumn,
})
</script>

<template>
  <div
    class="kanban__column"
    :class="[columnConfiguration?.ui?.containerClass, { 'is-disabled': isDisabled }]"
    :style="columnConfiguration?.ui?.containerStyle"
    .getColumn="() => column"
  >
    <slot
      name="header"
      :column
      :items
      :ui="columnConfiguration?.ui"
    >
      <KanbanColumnHeader
        :column
        :items
        :ui="columnConfiguration?.ui"
      />
    </slot>

    <slot
      name="content"
      :column
      :items
    >
      <VerticalScroller
        class="grow"
        :ui="{ contentClass: ({ defaults }) => `${defaults.all} kanban-container direction--vertical` }"
      >
        <KanbanContainer
          ref="containerEl"
          :ui="columnConfiguration?.ui"
          :sortable-options
          :items
          :item-key
          :disabled="isDisabled"
          :item-selected="isItemSelected"
          :animation-max-items="columnConfiguration?.animationMaxItems"
          direction="vertical"
          scroll-selector="kanban-container"
          class="kanban__column-content"
          @move:item="handleMoveItem"
        >
          <template #default="rowProps">
            <slot
              name="item"
              v-bind="rowProps"
            />
          </template>
        </KanbanContainer>
      </VerticalScroller>
    </slot>

    <slot
      name="disabled"
      :column
    />
  </div>
</template>

<style lang="scss" scoped>
.kanban__column {
  position: relative;
  display: flex;
  height: 100%;
  flex-direction: column;
  border-radius: var(--radius-custom);

  &-content {
    flex-grow: 1;
  }
}

:deep(.ghost) {
  &.dnd-item {
    &::after {
      position: absolute;
      inset: 0px;
      border-radius: var(--radius-custom);
      // The placeholder shows the card faded out where it will land
      background-color: color-mix(in oklab, var(--color-surface-muted) 70%, transparent);
      outline: 2px dashed var(--color-line);
      outline-offset: -2px;
      content: '';
    }
  }
}

:deep(.kanban-item) {
  margin-inline: calc(var(--spacing) * 2);
  margin-block: calc(var(--spacing) * 1.5);
  border-radius: var(--radius-custom);
}

:global(.drag) {
  z-index: var(--zMax);
  margin: calc(var(--spacing) * 2);
  background-color: transparent !important;

  &.kanban-item {
    rotate: 3deg;
  }
}
</style>
