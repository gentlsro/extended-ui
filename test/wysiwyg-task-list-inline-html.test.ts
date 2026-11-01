// @vitest-environment happy-dom
import type { JSONContent } from '@tiptap/core'
import { Editor } from '@tiptap/core'
import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it, vi } from 'vite-plus/test'

import { list } from '../app/extensions/list'
import { markdown } from '../app/extensions/markdown'

/**
 * Failure modes of the task list markdown round trip when a task item's line after a hard break
 * (`Shift + Enter`) starts with an inline node stored as HTML (a pasted image `<img>`, a file `<span>`):
 *
 * 1. The HTML line leaves the task item and becomes a paragraph below the list.
 * 2. The HTML line swallows the task items that follow, which become literal `- [ ]` text next to the images.
 * 3. Loading and saving again changes the stored markdown (and escapes the swallowed `- \[ \]`).
 * 4. Text right after the HTML on the same line, or several HTML nodes in a row, break the item.
 * 5. Subtasks and numbered task items behave differently.
 * 6. Block HTML (`<div>`, `<details>`) after an item is pulled into it instead of ending it.
 */

vi.mock('../app/components/WysiwygImage.vue', () => ({ default: {} }))
vi.mock('../app/components/WysiwygFile.vue', () => ({ default: {} }))
vi.mock('../app/functions/create-vue-node-view-renderer', () => ({ createVueNodeViewRenderer: () => null }))

const { wysiwygImageNode } = await import('../app/nodes/image.node')
const { fileNode } = await import('../app/nodes/file.node')

const IMG = '<img src="data:image/png;base64,AAA" alt="image.png" width="400" height="389" style="border-radius:4px;">'
const FILE = '<span data-type="wysiwyg-file" uuid="f1" filepath="a/b.pdf"></span>'

function parse(markdownText: string) {
  const editor = new Editor({
    extensions: [
      markdown(),
      StarterKit.configure({ bulletList: false, listItem: false, orderedList: false, listKeymap: false }),
      ...list(),
      wysiwygImageNode(),
      fileNode(),
    ],
    content: markdownText,
    contentType: 'markdown',
  })

  return editor
}

function roundTrip(markdownText: string) {
  return parse(markdownText).getMarkdown()
}

/**
 * Compact view of a node: text as-is, inline atoms by name, containers as `{ type: children }`
 */
function outline(node: JSONContent): unknown {
  if (node.type === 'text') {
    return node.text
  }

  if (!node.content) {
    return node.type
  }

  return { [node.type!]: node.content.map(outline) }
}

function blocks(markdownText: string) {
  return parse(markdownText).getJSON().content?.filter(node => node.type !== 'paragraph' || node.content).map(outline)
}

function taskItem(...paragraph: unknown[]) {
  return { taskItem: [{ paragraph }] }
}

describe('task list markdown with inline HTML after a hard break', () => {
  it('keeps a pasted image in its task item', () => {
    expect(blocks(`- [ ] First  \n${IMG}`)).toEqual([
      { taskList: [taskItem('First', 'hardBreak', 'wysiwygImage')] },
    ])
  })

  it('does not swallow the task items after the image', () => {
    expect(blocks(`- [ ] First  \n${IMG}\n- [ ] Second  \n${IMG}\n- [x] Third`)).toEqual([
      {
        taskList: [
          taskItem('First', 'hardBreak', 'wysiwygImage'),
          taskItem('Second', 'hardBreak', 'wysiwygImage'),
          taskItem('Third'),
        ],
      },
    ])
  })

  it('saves the same markdown after reloading', () => {
    const saved = `- [ ] First  \n${IMG}\n- [ ] Second  \n${IMG}${IMG}\n- [x] Third`

    expect(roundTrip(saved).trim()).toBe(saved)
  })

  it('keeps text after the image and several inline nodes on one line', () => {
    expect(blocks(`- [ ] First  \n${IMG}${FILE} after\n- [ ] Second`)).toEqual([
      {
        taskList: [
          taskItem('First', 'hardBreak', 'wysiwygImage', 'wysiwygFile', ' after'),
          taskItem('Second'),
        ],
      },
    ])
  })

  it('handles subtasks and numbered task items the same way', () => {
    expect(blocks(`1. [ ] First  \n${IMG}\n  1. [ ] Sub  \n  ${IMG}\n2. [ ] Second`)).toEqual([
      {
        taskList: [
          {
            taskItem: [
              { paragraph: ['First', 'hardBreak', 'wysiwygImage'] },
              { taskList: [taskItem('Sub', 'hardBreak', 'wysiwygImage')] },
            ],
          },
          taskItem('Second'),
        ],
      },
    ])
  })

  it('still ends the item at block HTML', () => {
    const doc = parse('- [ ] First\n<div>block</div>').getJSON()

    expect(doc.content?.[0]).toMatchObject({ type: 'taskList', content: [{ content: [{ content: [{ text: 'First' }] }] }] })
    expect(doc.content?.[0]?.content).toHaveLength(1)
    expect(JSON.stringify(doc.content?.[0])).not.toContain('block')
  })
})
