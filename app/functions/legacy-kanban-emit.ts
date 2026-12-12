// @vapor-exempt VDOM compatibility for callers that omitted the emit callback.
import type { IKanbanContainerEmits } from '../types/kanban-container-emits.type'

/** @deprecated Pass the owner's emit callback to useKanbanContainer. */
export function legacyKanbanEmit(): IKanbanContainerEmits {
  const instance = getCurrentInstance()
  if (!instance) {
    throw new Error('Pass the component emit callback to useKanbanContainer(props, emit)')
  }

  return instance.emit
}
