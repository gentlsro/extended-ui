import { mountSuspended } from '@nuxt/test-utils/runtime'
import type { SortableEvent } from 'sortablejs'
import { expect, it, vi } from 'vitest'

import KanbanContainer from '../app/components/KanbanContainer.vue'
import Sortable from '../app/constants/kanban-sortable'

async function mountColumn(onEnd: () => Promise<boolean>, ids = ['a', 'b', 'c']) {
  const wrapper = await mountSuspended(KanbanContainer, {
    props: {
      direction: 'vertical',
      items: ids.map(id => ({ id })),
      sortableOptions: { onEnd },
    },
  })
  const el = wrapper.get('.dnd-container').element as HTMLElement
  const sortable = Sortable.get(el)!

  function drop(id: string, to = el) {
    const item = el.querySelector(`[data-id="${id}"]`)!
    const event = {
      item,
      from: el,
      to,
      oldIndex: Array.from(el.children).indexOf(item),
      newIndex: 2,
    } as SortableEvent
    sortable.option('onStart')!(event)
    to.append(item)
    sortable.option('onEnd')!(event)
  }

  return { wrapper, el, drop }
}

it.each([true, false])('ignores a superseded drop resolving to %s', async decision => {
  const first = Promise.withResolvers<boolean>()
  const second = Promise.withResolvers<boolean>()
  const onEnd = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const { wrapper, el, drop } = await mountColumn(onEnd)

  try {
    drop('a')
    drop('b')
    first.resolve(decision)
    await first.promise
    expect(wrapper.emitted('update:items')).toBeUndefined()
    expect(el.querySelector('.is-intermediate')?.getAttribute('data-id')).toBe('b')
    second.resolve(true)
    await vi.waitFor(() => expect(wrapper.emitted('move:item')).toHaveLength(1))
    expect(wrapper.emitted('update:items')?.[0]?.[0]).toEqual([
      { id: 'a' },
      { id: 'c' },
      { id: 'b' },
    ])
    expect(el.querySelector('.is-intermediate')).toBeNull()
  } finally {
    wrapper.unmount()
  }
})

it('restores DOM order when the host declines a drop', async () => {
  const { wrapper, el, drop } = await mountColumn(async () => false)
  try {
    drop('a')
    await vi.waitFor(() => expect(el.firstElementChild?.getAttribute('data-id')).toBe('a'))
    expect(el.querySelector('.is-intermediate')).toBeNull()
    expect(wrapper.emitted('update:items')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})

it('releases Sortable and cancels pending approval when the column unmounts', async () => {
  const approval = Promise.withResolvers<boolean>()
  const { wrapper, el, drop } = await mountColumn(() => approval.promise)
  drop('a')
  wrapper.unmount()
  approval.resolve(true)
  await approval.promise
  expect(Sortable.get(el)).toBeFalsy()
  expect(el.querySelector('.is-intermediate')).toBeNull()
  expect(wrapper.emitted('update:items')).toBeUndefined()
})

it('restores a cross-column move when approval throws', async () => {
  const error = new Error('Rejected')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const left = await mountColumn(async () => {
    throw error
  })
  const right = await mountColumn(async () => true, ['d'])

  try {
    left.drop('b', right.el)
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.any(String), error))
    expect(left.el.children[1]?.getAttribute('data-id')).toBe('b')
    expect(right.el.children).toHaveLength(1)
    expect(left.wrapper.emitted('move:item')).toBeUndefined()
    expect(right.wrapper.emitted('move:item')).toBeUndefined()
  } finally {
    log.mockRestore()
    left.wrapper.unmount()
    right.wrapper.unmount()
  }
})

it('commits both ends of a cross-column move after approval', async () => {
  const approval = Promise.withResolvers<boolean>()
  const left = await mountColumn(() => approval.promise)
  const right = await mountColumn(async () => true, ['d'])

  try {
    left.drop('b', right.el)
    expect(left.wrapper.emitted('move:item')).toBeUndefined()
    expect(right.wrapper.emitted('move:item')).toBeUndefined()
    approval.resolve(true)
    await approval.promise
    expect(left.wrapper.emitted('move:item')?.[0]?.[0]).toMatchObject({
      item: { id: 'b' },
      fromIdx: 1,
    })
    expect(right.wrapper.emitted('move:item')?.[0]?.[0]).toMatchObject({
      item: { id: 'b' },
      toIdx: 1,
    })
  } finally {
    left.wrapper.unmount()
    right.wrapper.unmount()
  }
})

it('cancels the pending decision when reverted through the public instance method', async () => {
  const approval = Promise.withResolvers<boolean>()
  const { wrapper, el, drop } = await mountColumn(() => approval.promise)
  try {
    drop('a')
    const sortable = Sortable.get(el) as Sortable & { revertLastMove: () => boolean }
    expect(sortable.revertLastMove()).toBe(true)
    approval.resolve(true)
    await approval.promise
    expect(wrapper.emitted('move:item')).toBeUndefined()
    expect(el.firstElementChild?.getAttribute('data-id')).toBe('a')
    expect(el.querySelector('.is-intermediate')).toBeNull()
  } finally {
    wrapper.unmount()
  }
})
