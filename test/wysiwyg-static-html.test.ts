import { StarterKit } from '@tiptap/starter-kit'
import { MarkdownManager } from '@tiptap/markdown'
import { describe, expect, it } from 'vitest'

import { list } from '../app/extensions/list'
import { markdown } from '../app/extensions/markdown'
import { alignableBlocks, textAlignment } from '../app/extensions/text-alignment'
import { wysiwygContentToStaticHtml } from '../app/functions/wysiwyg-static-html'

/** The server render (no DOM): the content shows before the editor mounts */

const extensions = [
  StarterKit.configure({
    paragraph: false,
    heading: false,
    bulletList: false,
    listItem: false,
    orderedList: false,
    listKeymap: false,
  }),
  ...alignableBlocks(),
  textAlignment(),
  ...list(),
]

describe('wysiwyg static HTML', () => {
  it('renders a cancelled task as struck before hydration and leaves its child open', () => {
    const html = wysiwygContentToStaticHtml({
      content: '- [-] Skip\n  - [ ] Keep',
      contentType: 'markdown',
      extensions,
    })
    expect(html).toContain('<p><s>Skip</s></p>')
    expect(html).toContain('<p>Keep</p>')
    expect(html).not.toContain('data-checked="true"')
  })

  it('keeps task tokenizers local to each render', () => {
    const marked = new MarkdownManager({ extensions: [] }).instance
    const count = () => marked.defaults.extensions?.block?.length ?? 0
    const before = count()
    for (let i = 0; i < 3; i++) {
      const html = wysiwygContentToStaticHtml({ content: '- [x] Done', contentType: 'markdown', extensions })
      expect(html).toContain('data-type="taskList"')
    }
    expect(count()).toBe(before)
    expect(markdown().options.marked).not.toBe(markdown().options.marked)
  })

  it('renders markdown through the schema', () => {
    const html = wysiwygContentToStaticHtml({
      content: '## {align:center}Title\n\nSome **bold** & <b>raw</b> text\n\n- [x] Done\n- [ ] Open',
      contentType: 'markdown',
      extensions,
    })

    expect(html).toContain('<h2 style="text-align: center">Title</h2>')
    expect(html).toContain('<strong>bold</strong> &amp; <strong>raw</strong> text')
    expect(html).toContain('data-type="taskList"')
    expect(html).toContain('data-checked="true"')
  })

  it('reads a task list from HTML as a task list, not a bullet list', () => {
    const html = wysiwygContentToStaticHtml({
      content: '<ul data-type="taskList"><li data-checked="true" data-type="taskItem"><label><input type="checkbox"></label><div><p>Done</p></div></li></ul>',
      contentType: 'html',
      extensions,
    })

    expect(html).toContain('<ul data-type="taskList">')
    expect(html).toContain('data-checked="true"')
    expect(html).toContain('<p>Done</p>')
  })

  it('renders JSON', () => {
    const html = wysiwygContentToStaticHtml({
      content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: '<hi>',
                marks: [
                  { type: 'italic' },
                ],
              },
            ],
          },
        ],
      },
      contentType: 'json',
      extensions,
    })

    expect(html).toBe('<p><em>&lt;hi&gt;</em></p>')
  })

  it('renders HTML without what could run', () => {
    const html = wysiwygContentToStaticHtml({
      content: '<p onclick="alert(1)">Hi <strong>there</strong><script>alert(1)</script></p><img src=x onerror="alert(1)">',
      contentType: 'html',
      extensions,
    })

    expect(html).toBe('<p>Hi <strong>there</strong></p>')
  })
})
