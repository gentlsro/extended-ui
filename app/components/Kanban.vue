<script setup lang="ts">
import type Sortable from 'sortablejs'

// Types
import type { IKanbanEmits } from '../types/kanban-emits.type'
import type { IKanbanProps } from '../types/kanban-props.type'

// Store
import { kanbanIdKey, useKanbanStore } from '../stores/kanban.store'

// Functions
import { useKanbanMouseMove } from '../composables/useKanbanMouseMove'

// Components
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

// Utils
const uuid = injectLocal(kanbanIdKey, generateUUID())
provideLocal(kanbanIdKey, uuid)

// Store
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
  draggedItem,
  draggedColumn,
  disabledColumnIds,
} = storeToRefs(useKanbanStore())

// Utils
const mergedProps = computed(() => {
  return getComponentMergedProps('kanban', props) as Partial<IKanbanProps>
})

// Layout
const columnEls = useTemplateRefsList<InstanceType<typeof KanbanColumn>>()
const columns = defineModel<IItem[]>('columns', { required: true })
const items = defineModel<IItem[]>('items', { required: true })

const sortableOptions: Sortable.Options = {
  animation: 150,
  group: 'kanban-columns',
  swapThreshold: 0.75,
  handle: '.handle',
  scroll: false,

  // @ts-expect-error DOM function
  onStart: ev => draggedColumn.value = ev?.item.getItem?.(),
}

syncRef(items, storeItems, { direction: 'both' })
syncRef(columns, storeColumns, { direction: 'both' })
syncRef(toRef(props, 'itemKey'), itemKey, { direction: 'ltr' })
syncRef(toRef(props, 'mapKeyOrFnc'), mapKeyOrFnc, { direction: 'ltr' })
syncRef(toRef(props, 'columnKey'), columnKey, { direction: 'ltr' })
syncRef(toRef(props, 'selection', []), selectionStore, { direction: 'both' })
syncRef(toRef(() => mergedProps.value.selectionConfig), selectionConfig, { direction: 'ltr' })
syncRef(toRef(() => mergedProps.value.columnsConfig), columnsConfig, { direction: 'ltr' })
syncRef(toRef(props, 'disabledColumnIds', []), disabledColumnIds, { direction: 'ltr' })

watch(draggedItem, item => {
  const columns = columnEls.value.map(col => col.getKanbanColumn())

  if (item) {
    emits('drag:start', { item, columns })
  } else {
    emits('drag:end', { item, columns })
  }
})

const { handleMouseDown } = useKanbanMouseMove()
</script>

<template>
  <HorizontalScroller
    ref="kanbanHorizontalEl"
    :ui="{ contentClass: ({ defaults }) => `${defaults.all} kanban-container direction--horizontal p-x-2` }"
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
