import type { KanbanContainer } from '#components'
import Sortable from '../constants/kanban-sortable'

import type { IKanbanProps } from '../types/kanban-props.type'
import type { IKanbanSelection } from '../types/kanban-selection.type'

export const kanbanIdKey = Symbol('__kanbanId')

function getItemKey(itemOrId: any, itemKey: string): string {
  return typeof itemOrId === 'object'
    ? get(itemOrId, itemKey)
    : itemOrId
}

export function useKanbanStore(
  payload?: { kanbanId?: string, kanbanProps?: IKanbanProps },
) {
  const { kanbanProps, kanbanId } = payload ?? {}
  const _kanbanId = injectLocal(kanbanIdKey, kanbanId ?? useId())

  return defineStore(`kanban.${_kanbanId}`, () => {
    const itemKey = ref(kanbanProps?.itemKey ?? 'id')
    const columnKey = ref(kanbanProps?.columnKey ?? 'id')
    const mapKeyOrFnc = ref(kanbanProps?.mapKeyOrFnc ?? 'columnId')
    const positionKey = ref(kanbanProps?.positionKey ?? 'position')
    const positionGap = ref(kanbanProps?.positionGap ?? 1000)

    const draggedColumn = ref<IItem>()
    const columns = ref(kanbanProps?.columns ?? [])
    const disabledColumnIds = ref(kanbanProps?.disabledColumnIds ?? [])

    const draggedItem = ref<IItem>()
    const items = ref<IItem[]>(kanbanProps?.items ?? [])

    const highestItemPosition = computed(() => {
      let highest: number | undefined
      for (const item of items.value) {
        const position = get(item, positionKey.value)
        if (Number.isFinite(position) && (isNil(highest) || position > highest)) {
          highest = position
        }
      }

      return highest ?? positionGap.value
    })

    const selectionConfig = ref<IKanbanProps['selectionConfig']>(kanbanProps?.selectionConfig)
    const columnsConfig = ref<IKanbanProps['columnsConfig']>(kanbanProps?.columnsConfig)

    const selection = ref<IKanbanSelection[]>(kanbanProps?.selection ?? [])

    const selectionByKey = computed(() => {
      return selection.value.reduce((agg, selection) => {
        agg[selection.itemId] = true

        return agg
      }, Object.create(null) as Record<string, boolean>)
    })

    const pendingSelection = new Map<string | number, symbol>()

    async function toggleItemSelection(payload: {
      item: IItem
      el?: HTMLElement
      value?: boolean

      /**
       * When true, the method will use the `Sortable.utils.(de)select` method
       * to select/deselect the item in the Sortable instance
       */
      useSortableSelect?: boolean
    }) {
      const { item, el, value, useSortableSelect } = payload

      const {
        onSelect,
      } = selectionConfig.value ?? {}

      const _itemKey = itemKey.value
      const itemId = getItemKey(item, _itemKey)

      pendingSelection.delete(itemId)
      const selectionIdx = selection.value.findIndex(selectionItem => {
        return itemId === selectionItem.itemId
      })

      const itemEl = el ?? kanbanEl.value?.getElement()?.querySelector<HTMLElement>(
        `.kanban__column .dnd-item[data-id="${CSS.escape(String(itemId))}"]`,
      ) ?? undefined

      if (selectionIdx === -1 && value) {
        let allowed = onSelect?.({ item, selection })
        if (allowed instanceof Promise) {
          const request = Symbol('selection')
          pendingSelection.set(itemId, request)
          try {
            allowed = await allowed
            if (pendingSelection.get(itemId) !== request || selectionByKey.value[itemId]) {
              return
            }
          } finally {
            if (pendingSelection.get(itemId) === request) {
              pendingSelection.delete(itemId)
            }
          }
        }
        if (allowed === false) {
          if (itemEl) {
            Sortable.utils.deselect(itemEl)
          }

          return
        }

        selection.value = [
          ...selection.value,
          { item, itemId, itemEl },
        ]

        if (useSortableSelect && itemEl) {
          Sortable.utils.select(itemEl)
        }
      } else if (selectionIdx !== -1 && !value) {
        selection.value = selection.value.filter((_, idx) => idx !== selectionIdx)

        if (useSortableSelect && itemEl) {
          Sortable.utils.deselect(itemEl)
        }
      }
    }

    const kanbanEl = ref<InstanceType<typeof KanbanContainer>>()
    // HorizontalScroller is a Vapor component: `InstanceType` cannot read it, so its exposed API is spelled out
    const kanbanHorizontalEl = ref<{ scroll: (left: number, diff?: boolean) => void }>()

    const itemsByColumnId = computed<Record<string, IItem[]>>(() => {
      return items.value.reduce((agg, item) => {
        const itemColumnId = typeof mapKeyOrFnc.value === 'string'
          ? get(item, mapKeyOrFnc.value)
          : mapKeyOrFnc.value.getter(item, columns.value)

        if (agg[itemColumnId] === undefined) {
          agg[itemColumnId] = []
        }

        agg[itemColumnId].push(item)

        return agg
      }, Object.create(null) as Record<string, IItem[]>)
    })

    return {
      kanbanEl,
      kanbanHorizontalEl,

      itemKey,
      columnKey,
      mapKeyOrFnc,
      highestItemPosition,
      positionKey,
      positionGap,
      getItemKey,

      draggedColumn,
      columns,
      disabledColumnIds,

      draggedItem,
      items,
      itemsByColumnId,

      columnsConfig,
      selectionConfig,

      selection,
      selectionByKey,
      toggleItemSelection,
    }
  })()
}
