import Sortable, { MultiDrag } from 'sortablejs'

// Functions
import { CancelSortPlugin } from '../functions/sortable-cancel'

export default defineNuxtPlugin(() => {
  if (import.meta.client) {
    Sortable.mount(new MultiDrag())
  }
  // Sortable.mount(CancelSortPlugin())
})
