import { mountSuspended } from '@nuxt/test-utils/runtime'
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table'
import { expect, it, onTestFinished, vi } from 'vitest'
import { createVNode, defineComponent, shallowRef } from 'vue'

import { starterKit } from '../app/extensions/starter-kit'
import { table } from '../app/extensions/table'
import { alignableBlocks } from '../app/extensions/text-alignment'
import { wysiwygContentToStaticHtml } from '../app/functions/wysiwyg-static-html'
import Wysiwyg from '../app/components/Wysiwyg.vue'

async function mountEditor(props: Record<string, unknown>) {
  const onUpdate = vi.fn()
  const component = shallowRef<InstanceType<typeof Wysiwyg>>()
  const wrapper = await mountSuspended(defineComponent({
    // As a template compiles `v-model`: the store reads the bound props from the VNode
    setup: () => () => createVNode(Wysiwyg, {
      'ref': component,
      ...props,
      'onUpdate:modelValue': onUpdate,
    } as any, null, 8, ['modelValue', 'onUpdate:modelValue']),
  }))
  onTestFinished(() => wrapper.unmount())
  await vi.waitFor(() => expect(component.value?.getEditor()).toBeDefined())
  const editor = component.value!.getEditor()!

  return {
    editor,
    /** The model after an edit at the end of the document */
    async edit() {
      editor.commands.insertContentAt(editor.state.doc.content.size, {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Edited' },
        ],
      })
      await vi.waitFor(() => expect(onUpdate).toHaveBeenCalled())

      return onUpdate.mock.lastCall![0] as string
    },
  }
}

const markdown = '| Name | Note |\n| --- | --- |\n| Jana | a \\| b |\n\nText'

it('keeps a Markdown table, with a pipe in a cell, when other text is edited', async () => {
  const first = await mountEditor({ modelValue: markdown, contentType: 'markdown' })
  const saved = await first.edit()

  expect(saved).toContain('Jana')
  expect(saved).toContain('a \\| b')
  expect(saved).toContain('Edited')

  // Opened again: the same two columns
  const second = await mountEditor({ modelValue: saved, contentType: 'markdown' })
  const table = second.editor.state.doc.firstChild!
  expect(table.type.name).toBe('table')
  expect(table.child(1).childCount).toBe(2)
  expect(table.child(1).child(1).textContent).toBe('a | b')
})

it('keeps an HTML table', async () => {
  const { edit } = await mountEditor({
    modelValue: '<table><tbody><tr><td><p>Jana</p></td></tr></tbody></table><p>Text</p>',
    contentType: 'html',
  })

  expect(await edit()).toMatch(/<table.*<td[^>]*><p>Jana<\/p><\/td>/)
})

it('leaves the table to an app that brings its own', async () => {
  const own = Table.extend({
    addAttributes: () => ({
      own: { default: 'yes' },
    }),
  })
  const { editor } = await mountEditor({
    modelValue: markdown,
    contentType: 'markdown',
    extensions: [own, TableRow, TableHeader, TableCell],
  })

  expect(editor.state.doc.firstChild!.attrs.own).toBe('yes')
  expect(editor.extensionManager.extensions.filter(({ name }) => name === 'table')).toHaveLength(1)
})

it.each([
  ['markdown', markdown],
  ['html', '<table><tbody><tr><td><p>Jana</p></td></tr></tbody></table>'],
] as const)('renders a %s table before the editor mounts', (contentType, content) => {
  const html = wysiwygContentToStaticHtml({
    content,
    contentType,
    extensions: [
      starterKit(),
      ...alignableBlocks(),
      ...table(),
    ],
    renderers: {},
  })

  expect(html).toMatch(/<table[^>]*>.*<td[^>]*><p>Jana<\/p><\/td>/)
})

it('keeps the alignment of a Markdown table cell', async () => {
  const { editor, edit } = await mountEditor({
    modelValue: '| Name | Sum |\n| --- | --- |\n| Jana | {align:right}Total |',
    contentType: 'markdown',
  })

  expect(editor.getText()).not.toContain('{align')
  expect(editor.getHTML()).toMatch(/<p style="text-align: right;?">Total/)
  expect(await edit()).toContain('{align:right}Total')
})
