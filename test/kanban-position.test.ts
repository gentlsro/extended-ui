import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import type { SortableEvent } from 'sortablejs'
import Sortable from '../app/constants/kanban-sortable'
import Kanban from '../app/components/Kanban.vue'

it('sorts and moves cards using the configured position path and gap', async () => {
  const first = reactive({
    id: 2,
    columnId: 1,
    order: { rank: 10 },
  })
  const last = reactive({
    id: 1,
    columnId: 1,
    order: { rank: 40 },
  })
  const card = reactive({
    id: 3,
    columnId: 2,
    order: { rank: 60 },
  })
  const board = await mountSuspended(Kanban, {
    props: {
      columns: [
        { id: 1 },
        { id: 2 },
      ],
      items: [last, first, card],
      positionKey: 'order.rank',
      positionGap: 20,
    },
  })

  try {
    type Column = HTMLElement & {
      move: (payload: { fromIdx?: number, toIdx: number, item: typeof card }) => void
    }
    const columns = board.findAll('.kanban__column-content')
    const left = columns[0]!.element as Column
    const right = columns[1]!.element as Column

    expect(Array.from(left.children, child => child.getAttribute('data-id'))).toEqual(['2', '1'])

    left.move({ item: card, toIdx: 1 })
    await vi.waitFor(() => expect(card.order.rank).toBe(25))
    expect(card.columnId).toBe(1)
    expect(card).not.toHaveProperty('position')

    left.move({ item: card, fromIdx: 1, toIdx: 2 })
    await vi.waitFor(() => expect(card.order.rank).toBe(60))

    left.move({ item: card, fromIdx: 2, toIdx: 0 })
    await vi.waitFor(() => expect(card.order.rank).toBe(5))

    right.move({ item: card, toIdx: 0 })
    await vi.waitFor(() => expect(card.columnId).toBe(2))
    expect(card.order.rank).toBe(60)
  } finally {
    board.unmount()
  }
})

it.each([
  { before: 10, after: 11 },
  { before: 10, after: 10 },
  { before: undefined, after: 1 },
  { before: undefined, after: 0 },
  { before: undefined, after: -10 },
  { before: undefined, after: Number.NaN },
])('keeps the requested order between $before and $after', async ({ before, after }) => {
  const card = reactive({ id: 'z', lane: 'right', rank: 100 })
  const rows = [
    ...(before === undefined
      ? []
      : [
          { id: 'a', lane: 'left', rank: before },
        ]),
    { id: 'b', lane: 'left', rank: after },
    card,
  ]
  const board = await mountSuspended(Kanban, {
    props: {
      columns: [
        { key: 'left' },
        { key: 'right' },
      ],
      columnKey: 'key',
      items: rows,
      positionKey: 'rank',
      mapKeyOrFnc: {
        getter: item => item.lane,
        setter: (item, column, rank) => ({ ...item, lane: column.key, rank }),
      },
    },
  })

  try {
    const left = board.get('.kanban__column-content').element as HTMLElement & {
      move: (payload: { toIdx: number, item: typeof card }) => void
    }
    left.move({
      item: card,
      toIdx: before === undefined
        ? 0
        : 1,
    })
    await vi.waitFor(() => expect(card.lane).toBe('left'))
    expect(Number.isFinite(card.rank)).toBe(true)
    expect(Array.from(left.children, child => child.getAttribute('data-id')))
      .toEqual(before === undefined
        ? ['z', 'b']
        : ['a', 'z', 'b'])
  } finally {
    board.unmount()
  }
})

it('selects by custom column key and respects both immediate and asynchronous vetoes', async () => {
  const board = await mountSuspended(Kanban, {
    props: {
      columns: [
        { key: 'left' },
      ],
      columnKey: 'key',
      items: [1, 2, 3].map(id => ({ id, columnId: 'left', position: id })),
      selectionConfig: {
        enabled: true,
        onSelect: ({ item }) => item.id === 1
          ? false
          : Promise.resolve(item.id === 2
              ? false
              : undefined),
      },
    },
  })

  try {
    await board.get('[role="checkbox"]').trigger('click')
    await vi.waitFor(() => {
      expect(board.findAll('.dnd-item--selected').map(row => row.attributes('data-id'))).toEqual(['3'])
    })
    expect(board.emitted('update:selection')).toHaveLength(1)
  } finally {
    board.unmount()
  }
})

it('passes the dragged card to both board events and respects column approval', async () => {
  const onEnd = vi.fn(async () => false)
  const board = await mountSuspended(Kanban, {
    props: {
      columns: [
        { id: 'todo' },
        { id: 'done' },
      ],
      items: [
        { id: 'first', columnId: 'todo', position: 100 },
      ],
      columnsConfig: {
        sortableOptions: { onEnd },
      },
    },
  })
  try {
    const source = board.get('.kanban__column-content').element as HTMLElement
    const columns = board.get('.dnd-container').element as HTMLElement

    for (const from of [source, columns]) {
      const item = from.firstElementChild!
      const sortable = Sortable.get(from)!
      const event = {
        from,
        to: from,
        item,
        oldIndex: 0,
        newIndex: 0,
      } as SortableEvent
      sortable.option('onStart')!(event)
      await nextTick()
      from.append(item)
      sortable.option('onEnd')!(event)
      await nextTick()
    }

    expect(board.emitted('drag:start')?.[0]?.[0]).toMatchObject({
      item: { id: 'first' },
    })
    expect(board.emitted('drag:end')?.[0]?.[0]).toMatchObject({
      item: { id: 'first' },
    })
    expect(onEnd).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(columns.firstElementChild?.getAttribute('data-id')).toBe('todo'))
  } finally {
    board.unmount()
  }
})
