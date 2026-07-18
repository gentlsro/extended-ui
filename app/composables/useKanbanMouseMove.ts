// Store
import { useKanbanStore } from '../stores/kanban.store'

export function useKanbanMouseMove() {
  const { kanbanHorizontalEl } = storeToRefs(useKanbanStore())

  // State
  let lastX = 0

  function handleMouseDown(ev: MouseEvent) {
    lastX = ev.clientX

    const elements = document.elementsFromPoint(ev.clientX, ev.clientY)
    const isClickInContainer = elements.some(el => el.classList.contains('kanban-container'))
      && !elements.some(el => el.classList.contains('kanban-item') || (el.classList.contains('handle')))

    if (!isClickInContainer) {
      return
    }

    document.documentElement.style.cursor = 'grabbing'
    document.documentElement.style.userSelect = 'none'
    document.documentElement.addEventListener('mousemove', handleMouseMove)
    document.documentElement.addEventListener('mouseup', handleMouseUp)
  }

  function handleMouseMove(ev: MouseEvent) {
    const deltaX = lastX - ev.clientX

    lastX = ev.clientX

    kanbanHorizontalEl.value?.scroll(deltaX, true)
  }

  function handleMouseUp() {
    document.documentElement.removeEventListener('mousemove', handleMouseMove)
    document.documentElement.removeEventListener('mouseup', handleMouseUp)

    document.documentElement.style.cursor = ''
    document.documentElement.style.userSelect = ''
  }

  return {
    handleMouseDown,
  }
}
