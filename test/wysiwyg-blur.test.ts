import { mountSuspended } from '@nuxt/test-utils/runtime'
import { expect, it, vi } from 'vitest'
import { defineComponent, h, shallowRef } from 'vue'
import Wysiwyg from '../app/components/Wysiwyg.vue'
import WysiwygField from '../app/components/WysiwygField.vue'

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

it('forwards field changes, file updates and blur once each', async () => {
  const onBlur = vi.fn()
  const onFiles = vi.fn()
  const onUpdate = vi.fn()
  const wrapper = await mountSuspended(WysiwygField, {
    props: {
      'modelValue': 'Hello',
      'wysiwygProps': { contentType: 'text', preset: 'inline' },
      onBlur,
      'onUpdate:files': onFiles,
      'onUpdate:modelValue': onUpdate,
    },
  })

  try {
    const child = wrapper.getComponent(Wysiwyg)
    child.vm.$emit('update:modelValue', 'World')
    child.vm.$emit('update:files', [])
    child.vm.$emit('blur')
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(onUpdate).toHaveBeenCalledWith('World')
    expect(onFiles).toHaveBeenCalledExactlyOnceWith([])
    expect(onBlur).toHaveBeenCalledOnce()
  } finally {
    wrapper.unmount()
  }
})

it('routes validation focus to the editor and tracks editable focus', async ({ onTestFinished }) => {
  const validation = {
    path: 'body',
    isRequired: true,
    isValidationVisible: true,
    messages: ['Enter a note'],
  }
  const instance = shallowRef<InstanceType<typeof WysiwygField>>()
  const field = await mountSuspended(defineComponent({
    setup: () => () => h(WysiwygField, {
      ref: instance,
      validation,
      label: 'Note',
      modelValue: '',
      wysiwygProps: { contentType: 'text', preset: 'inline' },
    }),
  }), { attachTo: document.body })
  onTestFinished(() => field.unmount())
  expect(field.get('[data-slot="label"]').attributes('data-required')).toBeDefined()
  expect(field.get('[role="alert"]').text()).toBe('Enter a note')
  expect(instance.value?.isTouched()).toBe(false)
  await vi.waitFor(() => expect(field.find('[contenteditable="true"]').exists()).toBe(true))
  field.get<HTMLElement>('[aria-invalid="true"]').element.focus()
  await vi.waitFor(() => expect(document.activeElement).toBe(field.get('[contenteditable="true"]').element))
  expect(instance.value?.isTouched()).toBe(true)
})
