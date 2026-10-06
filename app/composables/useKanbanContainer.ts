import type Sortable from 'sortablejs'
import type { SortableEvent } from 'sortablejs'

// Types
import type { IKanbanContainerProps } from '../types/kanban-container-props.type'

export function useKanbanContainer(props: IKanbanContainerProps) {
  // Utils
  const self = getCurrentInstance()
  const hasJustBeenCalled = refAutoReset(false, 10)
  let lastX = 0
  let lastY = 0
  let lastHorizontalDirection: 'left' | 'right' | undefined
  let lastVerticalDirection: 'up' | 'down' | undefined
  const { x, y } = useSharedMouse()

  // Layout
  const sortable = shallowRef<Sortable>()
  const el = ref<HTMLDivElement>()
  const items = useVModel(props, 'items')
  const draggedItem = ref<IItem>()

  // Scroll containers on the page with the ancestors that clip them, collected when a drag starts
  let scrollers: Array<{ el: Element, clippers: Element[] }> = []

  const { resume, pause } = useRafFn(scrollContainers, { immediate: false })

  /**
   * A function that gets called when the sortable event starts
   */
  function onStart(ev: SortableEvent) {
    // @ts-expect-error DOM function
    draggedItem.value = ev.item.getItem()

    props.sortableOptions?.onStart?.(ev)

    // Start containers scrolling
    lastX = x.value
    lastY = y.value
    scrollers = [...document.getElementsByClassName(props.scrollSelector ?? 'kanban-container')]
      .map(el => ({ el, clippers: getClippingAncestors(el) }))

    resume()
  }

  /**
   * A function that gets called when the sortable event finishes
   */
  async function onEnd(ev: SortableEvent) {
    pause()
    scrollers = []

    // We are using the `CancelSortPlugin` which may modify the dragEnd event,
    // for that case, we make sure to ignore the first event
    // if (!hasJustBeenCalled.value) {
    //   hasJustBeenCalled.value = true

    //   return
    // }

    const from = ev.from as any
    const fromIdx = ev.oldIndex

    const to = ev.to as any
    const toIdx = ev.newIndex

    // We temporarily set a state before we actually perform/commit the move
    if (props.sortableOptions?.onEnd) {
      ev.item?.classList.add('is-intermediate')
    }

    const res = await props.sortableOptions?.onEnd?.(ev)

    if (res === false) {
      from?.revert?.()
      to?.revert?.()

      ev.item?.classList.remove('is-intermediate')

      return
    }

    ev.item?.classList.remove('is-intermediate')

    if (from === to && fromIdx === toIdx) {
      refresh()

      return
    }

    // Moved within the same list
    if (from === to) {
      from.move({ fromIdx, toIdx, item: draggedItem.value, from, to })
    }

    // Moved to different list
    else {
      from.move({ fromIdx, item: draggedItem.value, from, to })
      to.move({ toIdx, item: draggedItem.value, from, to })
    }
  }

  /**
   * Scrolls the underlying containers when dragging and nearing the edge
   */
  function scrollContainers() {
    const THRESHOLD = 120
    const containers = getContainersAtPointer()

    // Track horizontal direction movement
    if (x.value > lastX) {
      lastHorizontalDirection = 'right'
    } else if (x.value < lastX) {
      lastHorizontalDirection = 'left'
    }

    const horizontalContainers = containers
      .filter(container => container.classList.contains('direction--horizontal'))

    if (lastHorizontalDirection === 'right') {
      horizontalContainers.forEach(container => {
        const rect = container.getBoundingClientRect()
        const diff = (rect.x + rect.width) - x.value

        if (diff <= THRESHOLD && diff >= 0) {
          const speed = (1 - (diff / THRESHOLD)) * 15
          container.scrollLeft = container.scrollLeft + speed
        }
      })
    } else if (lastHorizontalDirection === 'left') {
      horizontalContainers.forEach(container => {
        const rect = container.getBoundingClientRect()
        const diff = x.value - rect.x

        if (diff <= THRESHOLD && diff >= 0) {
          const speed = (1 - (diff / THRESHOLD)) * 15
          container.scrollLeft = container.scrollLeft - speed
        }
      })
    }

    // Track vertical direction movement
    if (y.value > lastY) {
      lastVerticalDirection = 'down'
    } else if (y.value < lastY) {
      lastVerticalDirection = 'up'
    }

    // Handle vertical scrolling
    const verticalContainers = containers
      .filter(container => container.classList.contains('direction--vertical'))

    if (lastVerticalDirection === 'down') {
      verticalContainers.forEach(container => {
        const rect = container.getBoundingClientRect()
        const diff = (rect.y + rect.height) - y.value

        if (diff <= THRESHOLD && diff >= 0) {
          const speed = (1 - (diff / THRESHOLD)) * 15
          container.scrollTop = container.scrollTop + speed
        }
      })
    } else if (lastVerticalDirection === 'up') {
      verticalContainers.forEach(container => {
        const rect = container.getBoundingClientRect()
        const diff = y.value - rect.y

        if (diff <= THRESHOLD && diff >= 0) {
          const speed = (1 - (diff / THRESHOLD)) * 15
          container.scrollTop = container.scrollTop - speed
        }
      })
    }

    lastX = x.value
    lastY = y.value
  }

  /**
   * Ancestors whose overflow can hide part of the element
   */
  function getClippingAncestors(el: Element) {
    const clippers: Element[] = []

    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(parent)

      if (overflowX !== 'visible' || overflowY !== 'visible') {
        clippers.push(parent)
      }
    }

    return clippers
  }

  function isPointerInside(el: Element) {
    const rect = el.getBoundingClientRect()

    return x.value >= rect.left && x.value <= rect.right
      && y.value >= rect.top && y.value <= rect.bottom
  }

  /**
   * The scroll containers whose visible part is under the pointer. Compares
   * rectangles because `document.elementsFromPoint` hit-tests the whole page,
   * which is slow every frame on large boards
   */
  function getContainersAtPointer() {
    return scrollers
      .filter(({ el, clippers }) => isPointerInside(el) && clippers.every(isPointerInside))
      .map(({ el }) => el)
  }

  /**
   * Helper function that moves the item in the array
   */
  function move(payload: {
    item: IItem
    fromIdx?: number
    toIdx?: number
  }) {
    const { fromIdx, toIdx, item } = payload

    // If we moved an item within the container
    if (!isNil(fromIdx) && !isNil(toIdx)) {
      items.value = moveItem(items, fromIdx, toIdx)
    }

    // If we added an item from a different list
    else if (!isNil(toIdx)) {
      items.value = items.value.toSpliced(toIdx, 0, item)
    }

    // If we removed an item from a list
    else if (!isNil(fromIdx)) {
      items.value = items.value.toSpliced(fromIdx, 1)
    }

    requestAnimationFrame(() => {
      self?.emit(
        'move:item',
        {
          fromIdx,
          toIdx,
          item,
          items: items.value,
        },
      )
    })
  }

  /**
   * Syncs the sortable instance with the items
   */
  function refresh() {
    const itemIds = items.value.map(item => String(get(item, props.itemKey ?? 'id')))
    sortable.value?.sort(itemIds)

    requestAnimationFrame(() => {
      // @ts-expect-error Sortable method on the DOM element
      el.value?.update?.()
    })
  }

  /**
   * Reverts the last move
   */
  function revert() {
    // @ts-expect-error Plugin function
    sortable.value?.revertLastMove?.()
  }

  return {
    el,
    sortable,
    items,
    onStart,
    scrollContainers,
    onEnd,
    move,
    refresh,
    revert,
  }
}
