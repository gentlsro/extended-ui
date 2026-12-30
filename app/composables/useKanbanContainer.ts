import type Sortable from 'sortablejs'
import type { SortableEvent } from 'sortablejs'

import type { IKanbanContainerEmits } from '../types/kanban-container-emits.type'
import type { IKanbanContainerProps } from '../types/kanban-container-props.type'

import { legacyKanbanEmit } from '../functions/legacy-kanban-emit'

// Only one pending drop may own either end of a move. An unrelated board
// can continue to drag while this board waits for a decision.
const pendingDrops = new WeakMap<HTMLElement, () => void>()

export function useKanbanContainer(props: IKanbanContainerProps, emit: IKanbanContainerEmits = legacyKanbanEmit()) {
  let lastX = 0
  let lastY = 0
  let lastHorizontalDirection: 'left' | 'right' | undefined
  let lastVerticalDirection: 'up' | 'down' | undefined
  const { x, y } = useSharedMouse()

  const sortable = shallowRef<Sortable>()
  const el = ref<HTMLDivElement>()
  const items = computed({
    get: () => props.items,
    set: value => emit('update:items', value),
  })
  let draggedItem: IItem | undefined
  let undo: (() => boolean) | undefined
  let disposed = false

  // Set when the drag in progress was called off, so its end is no drop
  let isCancelled = false
  let stopDragListeners: (() => void) | undefined

  onBeforeUnmount(() => {
    disposed = true
    stopDragListeners?.()
    if (el.value) {
      pendingDrops.get(el.value)?.()
    }
    sortable.value?.destroy()
    sortable.value = undefined
    undo = undefined
  })

  // Scroll containers on the page with the ancestors that clip them, collected when a drag starts
  let scrollers: Array<{ el: Element, clippers: Element[] }> = []

  const { resume, pause } = useRafFn(scrollContainers, { immediate: false })

  /**
   * A function that gets called when the sortable event starts
   */
  function onStart(ev: SortableEvent) {
    pendingDrops.get(ev.from)?.()
    undo = undefined
    draggedItem = (ev.item as HTMLElement & { getItem: () => IItem }).getItem()

    isCancelled = false
    listenForCancel(ev)

    props.sortableOptions?.onStart?.(ev)

    lastX = x.value
    lastY = y.value
    scrollers = [
      ...document.getElementsByClassName(props.scrollSelector ?? 'kanban-container'),
    ]
      .map(el => ({
        el,
        clippers: getClippingAncestors(el),
      }))

    resume()
  }

  /**
   * Escape and a card released outside the board put the item back. Both are caught before Sortable ends the drag,
   * so for Sortable nothing has moved
   */
  function listenForCancel({ from, item }: SortableEvent) {
    stopDragListeners?.()

    function cancel() {
      const fromIdx = draggedItem
        ? items.value.indexOf(draggedItem)
        : -1
      isCancelled = true

      if (fromIdx >= 0) {
        item.remove()
        from.insertBefore(item, from.children.item(fromIdx))
      }
    }

    const stopKeydown = useEventListener(window, 'keydown', ev => {
      if (ev.key !== 'Escape') {
        return
      }

      // Escape is for the drag, not for a dialog around the board
      ev.preventDefault()
      ev.stopImmediatePropagation()
      cancel()
      // Sortable has no public way to end a drag. Without an event it would leave the clone on the page
      ;(sortable.value as Sortable & { _onDrop: (ev: Event) => void } | undefined)?._onDrop(new Event('cancel'))
    }, { capture: true })

    const stopRelease = useEventListener(window, ['pointerup', 'mouseup', 'touchend'], ev => {
      if (isReleasedOutside(ev, [from, item])) {
        cancel()
      }
    }, { capture: true })

    stopDragListeners = () => {
      stopKeydown()
      stopRelease()
      stopDragListeners = undefined
    }
  }

  /**
   * Whether a card was released outside the boards of the elements. Columns only move sideways, so they may be
   * released anywhere; so may the cards of a container without a board
   */
  function isReleasedOutside(ev: MouseEvent | TouchEvent, els: Element[]) {
    const boards = els
      .map(el => el.closest('.kanban-container.direction--horizontal'))
      .filter(board => !isNil(board))
    const pointer = 'changedTouches' in ev
      ? ev.changedTouches[0]
      : ev

    if (props.direction === 'horizontal' || !boards.length || !pointer) {
      return false
    }

    return boards.every(board => {
      const rect = board.getBoundingClientRect()

      return pointer.clientX < rect.left || pointer.clientX > rect.right
        || pointer.clientY < rect.top || pointer.clientY > rect.bottom
    })
  }

  /**
   * A function that gets called when the sortable event finishes
   */
  async function onEnd(ev: SortableEvent) {
    pause()
    scrollers = []

    const item = draggedItem
    draggedItem = undefined
    stopDragListeners?.()
    if (!item || disposed) {
      return
    }
    if (isCancelled) {
      props.sortableOptions?.onCancel?.(ev)

      return
    }

    type Container = HTMLElement & { move: typeof move }
    const from = ev.from as Container
    const to = ev.to as Container
    // Reverting a previous pending drop may have changed Sortable's indices.
    pendingDrops.get(to)?.()
    const fromIdx = items.value.indexOf(item)
    const toIdx = Array.from(to.children).indexOf(ev.item)
    const changed = from !== to || fromIdx !== toIdx

    function release() {
      pendingDrops.delete(from)
      pendingDrops.delete(to)
      ev.item.classList.remove('is-intermediate')
    }

    // Give each approval its own identity, even when the same card is moved twice.
    const cancel = () => revert()
    undo = () => {
      if (pendingDrops.get(from) === cancel) {
        release()
      }
      if (!changed || fromIdx < 0 || ev.item.parentElement !== to) {
        return false
      }

      ev.item.remove()
      from.insertBefore(ev.item, from.children.item(fromIdx))

      return true
    }
    pendingDrops.set(from, cancel)
    pendingDrops.set(to, cancel)

    let accepted = false
    try {
      if (props.sortableOptions?.onEnd) {
        ev.item.classList.add('is-intermediate')
        accepted = await props.sortableOptions.onEnd(ev) !== false
      } else {
        accepted = true
      }
    } catch (error) {
      console.error('[Kanban] Drop approval failed', error)
    }

    if (pendingDrops.get(from) !== cancel) {
      return
    }
    if (!accepted || toIdx < 0 || items.value[fromIdx] !== item) {
      cancel()

      return
    }

    release()
    if (!changed) {
      refresh()
    } else if (from === to) {
      from.move({ fromIdx, toIdx, item })
    } else {
      from.move({ fromIdx, item })
      to.move({ toIdx, item })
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

    // Keep the new order even for controlled columns whose parent derives items from their positions.
    let moved: IItem[]
    if (!isNil(fromIdx) && !isNil(toIdx)) {
      moved = moveItem(items, fromIdx, toIdx)
    } else if (!isNil(toIdx)) {
      moved = items.value.toSpliced(toIdx, 0, item)
    } else if (!isNil(fromIdx)) {
      moved = items.value.toSpliced(fromIdx, 1)
    } else {
      return
    }

    items.value = moved
    emit('move:item', { fromIdx, toIdx, item, items: moved })
  }

  /**
   * Syncs the sortable instance with the items
   */
  function refresh() {
    const itemIds = items.value.map(item => String(get(item, props.itemKey ?? 'id')))
    sortable.value?.sort(itemIds)
  }

  /**
   * Reverts the last move
   */
  function revert() {
    const restore = undo
    undo = undefined

    return restore?.() ?? false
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
