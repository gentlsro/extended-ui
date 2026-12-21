import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import { Menu, NumberInput, TextInput } from '#components'
import Wysiwyg from '../app/components/Wysiwyg.vue'
import WysiwygCommandsLink from '../app/components/WysiwygCommands/WysiwygCommandsLink.vue'
import WysiwygCommandsTextSize from '../app/components/WysiwygCommands/WysiwygCommandsTextSize.vue'

it('keeps link text a string when the title field is cleared', async () => {
  const wrapper = await mountSuspended(Wysiwyg, {
    props: { modelValue: '<p>Hello</p>', contentType: 'html' },
    slots: {
      sink: () => h(WysiwygCommandsLink),
    },
  })

  try {
    wrapper.getComponent(Menu).vm.show()
    const title = await vi.waitFor(() => wrapper.getComponent(TextInput))

    title.vm.$emit('update:modelValue', null)
    await nextTick()
    expect(title.props('modelValue')).toBe('')
  } finally {
    wrapper.unmount()
  }
})

it('preserves the current font size while the input is cleared for typing', async () => {
  const wrapper = await mountSuspended(Wysiwyg, {
    props: { modelValue: '<p>Hello</p>', contentType: 'html' },
    slots: {
      sink: () => h(WysiwygCommandsTextSize),
    },
    global: {
      stubs: { transition: false },
    },
  })

  try {
    const editor = await vi.waitFor(() => {
      const current = wrapper.vm.getEditor()

      expect(current).toBeDefined()

      return current!
    })
    editor.commands.selectAll()
    wrapper.getComponent(Menu).vm.show()
    const size = await vi.waitFor(() => wrapper.getComponent(NumberInput))

    size.vm.$emit('update:modelValue', 18)
    expect(editor.getAttributes('textStyle').fontSize).toBe('18px')
    size.vm.$emit('update:modelValue', undefined)
    expect(editor.getAttributes('textStyle').fontSize).toBe('18px')
    size.vm.$emit('update:modelValue', 22)
    expect(editor.getAttributes('textStyle').fontSize).toBe('22px')
  } finally {
    wrapper.unmount()
  }
})
