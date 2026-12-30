<script setup lang="ts">
import type { IKanbanEmits } from '../types/kanban-emits.type'
import type { IKanbanContainerProps } from '../types/kanban-container-props.type'
import type { IKanbanProps } from '../types/kanban-props.type'

import { kanbanIdKey, useKanbanStore } from '../stores/kanban.store'

import { useKanbanMouseMove } from '../composables/useKanbanMouseMove'

import type KanbanColumn from './KanbanColumn.vue'

const props = withDefaults(defineProps<IKanbanProps>(), {
  ...getComponentProps('kanban'),
})

const emits = defineEmits<IKanbanEmits>()
defineSlots<{
  'column-header'?: (props: { items: any[], column: any }) => any
  'item'?: (props: { item: any, column: any }) => any
  'disabled'?: (props: { column: any }) => any
}>()

const uuid = injectLocal(kanbanIdKey, generateUUID())
provideLocal(kanbanIdKey, uuid)

const {
  kanbanEl,
  kanbanHorizontalEl,
  itemKey,
  columnKey,
  items: storeItems,
  columns: storeColumns,
  selection: selectionStore,
  selectionConfig,
  columnsConfig,
  mapKeyOrFnc,
  positionKey,
  positionGap,
  draggedItem,
  draggedColumn,
  disabledColumnIds,
} = storeToRefs(useKanbanStore())

const mergedProps = computed(() => {
  return getComponentMergedProps('kanban', props)
})

const columnEls = useTemplateRefsList<InstanceType<typeof KanbanColumn>>()
const columns = defineModel<IItem[]>('columns', { required: true })
const items = defineModel<IItem[]>('items', { required: true })

const selection = defineModel<NonNullable<IKanbanProps['selection']>>('selection', {
  default: () => [],
})

const sortableOptions = computed<IKanbanContainerProps['sortableOptions']>(() => ({
  animation: 150,
  group: 'kanban-columns',
  swapThreshold: 0.75,
  handle: '.handle',
  scroll: false,
  ...mergedProps.value.columnsConfig?.sortableOptions,
  onStart(ev) {
    draggedColumn.value = (ev.item as HTMLElement & { getItem: () => IItem }).getItem()
    mergedProps.value.columnsConfig?.sortableOptions?.onStart?.(ev)
  },
  onEnd(ev) {
    draggedColumn.value = undefined

    return mergedProps.value.columnsConfig?.sortableOptions?.onEnd?.(ev)
  },
  onCancel(ev) {
    draggedColumn.value = undefined
    mergedProps.value.columnsConfig?.sortableOptions?.onCancel?.(ev)
  },
}))

syncRef(items, storeItems, { direction: 'both' })
syncRef(columns, storeColumns, { direction: 'both' })
syncRefs(toRef(props, 'itemKey'), itemKey)
syncRefs(toRef(props, 'mapKeyOrFnc'), mapKeyOrFnc)
syncRefs(toRef(props, 'columnKey'), columnKey)
syncRefs(toRef(props, 'positionKey'), positionKey)
syncRefs(toRef(props, 'positionGap'), positionGap)
selectionStore.value = selection.value
syncRef(selection, selectionStore, { direction: 'both', immediate: false })
syncRefs(toRef(() => mergedProps.value.selectionConfig), selectionConfig)
syncRefs(toRef(() => mergedProps.value.columnsConfig), columnsConfig)
syncRefs(toRef(props, 'disabledColumnIds', []), disabledColumnIds)

watch(draggedItem, (item, previous) => {
  const columns = columnEls.value.map(col => col.getKanbanColumn())

  if (item) {
    emits('drag:start', { item, columns })
  } else {
    emits('drag:end', { item: previous, columns })
  }
})

const { handleMouseDown } = useKanbanMouseMove()
</script>

<template>
  <HorizontalScroller
    ref="kanbanHorizontalEl"
    no-wheel-scroll
    :ui="{ contentClass: ({ defaults }) => `${defaults.all} kanban-container direction--horizontal` }"
  >
    <KanbanContainer
      ref="kanbanEl"
      v-bind="mergedProps.containerProps"
      v-model:items="storeColumns"
      class="kanban"
      direction="horizontal"
      :sortable-options
      scroll-selector="kanban-container"
      :item-key="columnKey"
      @mousedown="handleMouseDown"
    >
      <template #default="{ item: column }">
        <KanbanColumn
          :ref="columnEls.set"
          :column
          :column-configuration="mergedProps.columnConfiguration"
        >
          <template #header="headerProps">
            <slot
              v-bind="headerProps"
              name="column-header"
            />
          </template>

          <template #item="rowProps">
            <slot
              v-bind="rowProps"
              :column
              name="item"
            />
          </template>

          <template #disabled="disabledProps">
            <slot
              v-bind="disabledProps"
              name="disabled"
            />
          </template>
        </KanbanColumn>
      </template>
    </KanbanContainer>
  </HorizontalScroller>
</template>
