<script setup lang="ts">
import { klona } from 'klona/full'
import type Sortable from 'sortablejs'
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

const items = computed(() => {
  return (itemsByColumnId.value[get(column.value, columnKey.value)] ?? [])
    .toSorted((a, b) => {
      return a.position - b.position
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
    // multiDrag: true,
    // multiDragKey: 'ctrl',
    // selectedClass: 'dnd-item--selected',
    // onSelect: (ev: any) => {
    //   const item = ev?.item.getItem?.()

    //   if (item) {
    //     kanbanStore.toggleItemSelection({
    //       item,
    //       el: ev?.item,
    //       value: true,
    //     })
    //   }
    // },
    // onDeselect: (ev: any) => {
    //   const item = ev?.item.getItem?.()
    //   if (item) {
    //     kanbanStore.toggleItemSelection({
    //       item,
    //       el: ev?.item,
    //       value: false,
    //     })
    //   }
    // },

    onStart: ev => {
      // @ts-expect-error DOM function
      draggedItem.value = ev?.item.getItem?.()

      props.columnConfiguration?.sortableOptions?.onStart?.(ev)
    },

    onEnd: async ev => {
      draggedItem.value = undefined

      return props.columnConfiguration?.sortableOptions?.onEnd?.(ev)
    },
  } as Sortable.SortableOptions
})

async function handleMoveItem(payload: {
  toIdx?: number
  item: IItem
}) {
  const { toIdx, item } = payload

  // If there is no `toIdx`, it means that we removed the item from this column
  if (!isNil(toIdx)) {
    const newPosition = getNewPosition({ toIdx })
    const columnId = get(column.value, columnKey.value)

    if (typeof mapKeyOrFnc.value === 'string') {
      const itemColumnIdKey = mapKeyOrFnc.value
      item.position = newPosition
      item[itemColumnIdKey] = columnId
    } else {
      const { setter } = mapKeyOrFnc.value
      const updatedItem = setter(klona(item), column, newPosition)

      Object.assign(item, updatedItem)
    }
  }
}

function getNewPosition(payload: { toIdx: number }) {
  const { toIdx } = payload

  let newPosition = 0

  // When there are no items in this column, we set the position to the highest position + gap
  if (!items.value.length) {
    newPosition = highestItemPosition.value + positionGap.value
  } else {
    const _containerEl = unrefElement(containerEl as any) as HTMLElement
    const children = Array.from(_containerEl.children) as HTMLElement[]

    const preceedingChild = children[toIdx - 1] as HTMLElement
    const succeedingChild = children[toIdx + 1] as HTMLElement

    // @ts-expect-error
    const preceedingPosition = preceedingChild?.getItem?.()?.position

    // @ts-expect-error
    const succeedingPosition = succeedingChild?.getItem?.()?.position

    if (isNil(preceedingPosition)) {
      newPosition = Math.round((items.value[0]?.position ?? 0) / 2)
    } else if (isNil(succeedingPosition)) {
      newPosition = (items.value[items.value.length - 1]?.position ?? 0) + positionGap.value
    } else {
      newPosition = Math.round((preceedingPosition + succeedingPosition) / 2)
    }
  }

  return newPosition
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
