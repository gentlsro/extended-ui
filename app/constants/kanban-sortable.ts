import Sortable, { MultiDrag } from 'sortablejs'

// Mount with the Kanban module, before any container or selection uses it.
// The utility also guards against a second mount after HMR or by the host.
if (import.meta.client && !Sortable.utils.select) {
  Sortable.mount(new MultiDrag())
}

export default Sortable
