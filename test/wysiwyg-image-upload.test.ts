import { mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { createVNode, defineComponent, h, ref } from 'vue'

import Form from '#layers/ui/app/components/Form/Form.vue'
import Wysiwyg from '../app/components/Wysiwyg.vue'
import WysiwygField from '../app/components/WysiwygField.vue'
import { insertFileImageElement } from '../app/functions/insert-file-image'
import { wysiwygImageUploads } from '../app/functions/wysiwyg-image-uploads'

// The drawing itself needs a canvas; only what is saved of it matters here
vi.mock('../app/components/ImageZoomPreview.vue', () => ({
  default: defineComponent({
    emits: ['save'],
    setup: (_, { emit }) => () => h('button', {
      class: 'save-drawing',
      onClick: () => emit('save', 'data:image/png;base64,AA=='),
    }),
  }),
}))

type IUploadPayload = Parameters<FileModel['upload']>[0] & {}

let uploads: Array<IUploadPayload & { file: FileModel }>

beforeEach(() => {
  uploads = []
  vi.spyOn(FileModel.prototype, 'upload').mockImplementation(async function (this: FileModel, payload) {
    uploads.push({ ...payload, file: this })
  })
  // Loads at once; happy-dom loads no images
  vi.stubGlobal('Image', class {
    naturalWidth = 100
    naturalHeight = 100
    onload?: () => void
    get src() {
      return ''
    }

    set src(_: string) {
      queueMicrotask(() => this.onload?.())
    }
  })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function uploadedAs(path: string) {
  return {
    data: {
      uploadedFiles: [
        { path },
      ],
    },
  }
}

async function mountEditor(props: Record<string, unknown> = {}) {
  const isShown = ref(true)
  const model = ref('Text')
  const onSubmit = vi.fn()
  const wrapper = await mountSuspended(defineComponent({
    setup: () => () => h(Form, {
      onSubmit: () => onSubmit(model.value),
    }, {
      // As a template compiles `v-model`: the store reads the bound props from the VNode
      default: () => isShown.value && createVNode(Wysiwyg, {
        ...props,
        'contentType': 'markdown',
        'image': true,
        'allowFiles': true,
        'modifiers': { uploadFilesImmediately: true, preferInlineImage: true },
        'modelValue': model.value,
        'onUpdate:modelValue': (value: string) => model.value = value,
      } as any, null, 8, ['modelValue', 'onUpdate:modelValue']),
    }),
  }))
  onTestFinished(() => wrapper.unmount())
  const component = wrapper.getComponent(Wysiwyg).vm
  await vi.waitFor(() => expect(component.getEditor()).toBeDefined())
  const editor = component.getEditor()!

  return {
    isShown,
    wrapper,
    model,
    editor,
    component,
    onSubmit,
    submit: () => wrapper.get('form').trigger('submit'),
    async insert() {
      const count = uploads.length
      const event = new Event('paste', { bubbles: true, cancelable: true })
      const files = [
        new File(['photo'], 'photo.png', { type: 'image/png' }),
      ]
      Object.assign(event, {
        clipboardData: {
          files,
          items: [],
          types: ['Files'],
          getData: () => '',
        },
      })
      editor.view.dom.dispatchEvent(event)
      await vi.waitFor(() => expect(uploads).toHaveLength(count + 1))

      return uploads.at(-1)!
    },
  }
}

it('never puts an image without an address in the model, and a Form saves once it has one', async () => {
  const { model, onSubmit, submit, insert } = await mountEditor()
  const upload = await insert()

  expect(model.value).not.toContain('<img')
  await submit()
  expect(onSubmit).not.toHaveBeenCalled()

  upload.onComplete!(uploadedAs('https://files.example/photo.png'))
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(onSubmit.mock.calls[0]![0]).toContain('src="https://files.example/photo.png"')
})

it('stops the save with an error when an upload failed, until the image is retried', async () => {
  const { wrapper, onSubmit, submit, insert } = await mountEditor()
  const upload = await insert()
  await submit()

  // The app's handler may report it on the file only
  upload.file.hasError = true
  await vi.waitFor(() => expect(wrapper.text()).toContain('An image could not be uploaded'), { timeout: 10_000 })
  expect(onSubmit).not.toHaveBeenCalled()

  await wrapper.get('.wysiwyg-image__failed button').trigger('click')
  await submit()
  uploads.at(-1)!.onComplete!(uploadedAs('https://files.example/photo.png'))
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(wrapper.text()).not.toContain('An image could not be uploaded')
})

it('says outside a Form whether the images were uploaded; a removed image ends the wait', async () => {
  const { editor, component, insert } = await mountEditor()

  expect(await component.waitForUploads()).toBe(true)
  const upload = await insert()
  const failed = component.waitForUploads()
  upload.onError!(new Error('offline'))
  expect(await failed).toBe(false)

  editor.commands.setContent('Text')
  await insert()
  const removed = component.waitForUploads()
  editor.commands.setContent('Text')
  expect(await removed).toBe(true)
})

it('keeps the image a drawing replaces until the drawing is uploaded', async () => {
  const src = 'https://files.example/photo.png'
  const { wrapper, model } = await mountEditor()
  model.value = `<img src="${src}" alt="Photo">`
  await vi.waitFor(() => expect(wrapper.find('.zoom-btn').exists()).toBe(true))
  vi.stubGlobal('fetch', async () => ({
    blob: async () => new Blob(['x'], { type: 'image/png' }),
  }))

  await wrapper.get('.zoom-btn').trigger('click')
  await vi.waitFor(() => expect(wrapper.find('.save-drawing').exists()).toBe(true))
  await wrapper.get('.save-drawing').trigger('click')
  await vi.waitFor(() => expect(uploads).toHaveLength(1))
  expect(model.value).toContain(` src="${src}"`)

  uploads[0]!.onComplete!(uploadedAs('https://files.example/drawing.png'))
  await vi.waitFor(() => expect(model.value).toContain(' src="https://files.example/drawing.png"'))
  expect(model.value).toContain(`data-original-src="${src}"`)

  // Reverted before the next drawing is uploaded: that one does not come back
  await wrapper.get('.zoom-btn').trigger('click')
  await vi.waitFor(() => expect(wrapper.find('.save-drawing').exists()).toBe(true))
  await wrapper.get('.save-drawing').trigger('click')
  await vi.waitFor(() => expect(uploads).toHaveLength(2))
  await wrapper.get('[data-testid="wysiwyg-image-draw-revert"]').trigger('mousedown')
  uploads[1]!.onComplete!(uploadedAs('https://files.example/second.png'))
  await new Promise(resolve => setTimeout(resolve, 50))
  expect(model.value).toContain(` src="${src}"`)
})

it('forgets the uploads of a closed editor', async () => {
  const { wrapper, insert } = await mountEditor()
  await insert()
  expect(wysiwygImageUploads.size).toBeGreaterThan(0)
  wrapper.unmount()
  expect(wysiwygImageUploads.size).toBe(0)
})

it('stops the save when the editor closes during the wait; the next one goes through', async () => {
  const { isShown, wrapper, component, onSubmit, submit, insert } = await mountEditor()
  await insert()
  const uploaded = component.waitForUploads()
  await submit()
  isShown.value = false

  await vi.waitFor(() => expect(wrapper.text()).toContain('The editor closed before'), { timeout: 10_000 })
  expect(await uploaded).toBe(false)
  expect(onSubmit).not.toHaveBeenCalled()
  await submit()
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(wrapper.text()).not.toContain('The editor closed before')
})

it('saves an image that is uploaded after the blur of a save-on-blur editor', async () => {
  const { model, insert } = await mountEditor({ emitOnBlur: true })
  const upload = await insert()
  upload.onComplete!(uploadedAs('https://files.example/photo.png'))
  await vi.waitFor(() => expect(model.value).toContain('https://files.example/photo.png'))
})

it('waits for a pasted image whose size is still loading', async () => {
  const loads: Array<() => void> = []
  const { onSubmit, submit, insert } = await mountEditor()
  vi.stubGlobal('Image', class {
    naturalWidth = 100
    naturalHeight = 100
    onload?: () => void
    get src() {
      return ''
    }

    set src(_: string) {
      loads.push(() => this.onload?.())
    }
  })
  const inserted = insert()
  await submit()
  expect(onSubmit).not.toHaveBeenCalled()

  loads.shift()!()
  const upload = await inserted
  upload.onComplete!(uploadedAs('https://files.example/photo.png'))
  loads.shift()!()
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(onSubmit.mock.calls[0]![0]).toContain('https://files.example/photo.png')
})

it('goes on in the field with an image still uploading when the drawer closes', async () => {
  const model = ref<unknown>('Text')
  const onSubmit = vi.fn()
  const wrapper = await mountSuspended(defineComponent({
    setup: () => () => h(Form, {
      onSubmit: () => onSubmit(model.value),
    }, {
      default: () => h(WysiwygField, {
        'withDrawer': true,
        'wysiwygProps': {
          contentType: 'markdown',
          image: true,
          modifiers: { uploadFilesImmediately: true, preferInlineImage: true },
        } as any,
        'modelValue': model.value,
        'onUpdate:modelValue': (value: unknown) => model.value = value,
      }),
    }),
  }))
  onTestFinished(() => wrapper.unmount())
  await wrapper.get('[aria-label="Expand"]').trigger('click')
  await vi.waitFor(() => expect(wrapper.findAllComponents(Wysiwyg)).toHaveLength(2), { timeout: 10_000 })
  const drawer = wrapper.findAllComponents(Wysiwyg)[1]!
  await vi.waitFor(() => expect(drawer.vm.getEditor()).toBeDefined())
  insertFileImageElement({
    img: new FileModel({
      file: new File(['photo'], 'photo.png', { type: 'image/png' }),
    }),
    getStore: drawer.vm.getStore,
  })
  await vi.waitFor(() => expect(uploads).toHaveLength(1))

  wrapper.getComponent({ name: 'Drawer' }).vm.$emit('update:modelValue', false)
  await wrapper.get('form').trigger('submit')
  expect(onSubmit).not.toHaveBeenCalled()
  uploads[0]!.onComplete!(uploadedAs('https://files.example/photo.png'))
  await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(onSubmit.mock.calls[0]![0]).toContain('https://files.example/photo.png')
})
