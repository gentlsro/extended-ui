import { mountSuspended } from '@nuxt/test-utils/runtime'
import { StarterKit } from '@tiptap/starter-kit'
import { Editor } from '@tiptap/vue-3'
import { afterEach, describe, expect, it } from 'vitest'

import WysiwygPalette from '../app/components/WysiwygPalette.vue'

let editor: Editor | undefined
let wrapper: Awaited<ReturnType<typeof mountSuspended>> | undefined

afterEach(() => {
  wrapper?.unmount()
  editor?.destroy()
})

const frame = () => new Promise(resolve => requestAnimationFrame(resolve))

async function mountPalette() {
  editor = new Editor({
    extensions: [StarterKit],
    content: '<p>/</p>',
  })
  wrapper = await mountSuspended(WysiwygPalette, {
    props: {
      editor,
      slash: { from: 1, to: 2, query: '' },
    },
  })
}

/** Types a letter of the command: the palette gets it at once, the editor's reactive state follows two frames later */
async function type(letter: string, query: string) {
  editor!.view.dispatch(editor!.state.tr.insertText(letter, editor!.state.doc.content.size - 1))
  await wrapper!.setProps({
    slash: { from: 1, to: query.length + 2, query },
  })
}

async function press(key: string) {
  const { handleKey } = wrapper!.vm as unknown as { handleKey: (event: KeyboardEvent) => void }
  handleKey(new KeyboardEvent('keydown', { key }))
  await nextTick()
}

const selected = () => wrapper!.find('[aria-selected=true] .truncate').text()

describe('wysiwygPalette', () => {
  it('keeps the row picked right after a letter when the editor state catches up', async () => {
    await mountPalette()
    await type('h', 'h')
    const first = selected()
    await press('ArrowDown')
    const second = selected()
    expect(second).not.toBe(first)

    for (let i = 0; i < 4; i++) {
      await frame()
    }
    expect(selected()).toBe(second)

    await press('Enter')
    expect(editor!.getJSON().content?.[0]).toMatchObject({
      type: 'heading',
      attrs: { level: 2 },
    })
  })

  it('starts over on the first row with each letter, also when the same rows match', async () => {
    await mountPalette()
    await type('h', 'h')
    const first = selected()
    await press('ArrowDown')
    await type('e', 'he')
    expect(selected()).toBe(first)
  })
})
