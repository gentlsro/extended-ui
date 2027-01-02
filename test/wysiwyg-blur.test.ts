import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, it, vi } from 'vitest'
import { defineComponent, h, shallowRef } from 'vue'
import Wysiwyg from '../app/components/Wysiwyg.vue'

it('forwards a single blur from the editor to the parent', async () => {
  const onBlur = vi.fn()
  const component = shallowRef<InstanceType<typeof Wysiwyg>>()
  const wrapper = await mountSuspended(defineComponent({
    setup: () => () => h(Wysiwyg, {
      ref: component,
      modelValue: 'Hello',
      contentType: 'text',
      preset: 'inline',
      onBlur,
    }),
  }))

  try {
    await vi.waitFor(() => expect(component.value?.getEditor()).toBeDefined())
    const input = component.value!.getEditor()!.view.dom
    input.dispatchEvent(new FocusEvent('focus'))
    input.dispatchEvent(new FocusEvent('blur'))
    expect(onBlur).toHaveBeenCalledTimes(1)
  } finally {
    wrapper.unmount()
  }
})
