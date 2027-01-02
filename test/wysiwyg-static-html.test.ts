import { StarterKit } from '@tiptap/starter-kit'
import { describe, expect, it } from 'vitest'

import { list } from '../app/extensions/list'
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
  it('renders HTML without what could run', () => {
    const html = wysiwygContentToStaticHtml({
      content: '<p onclick="alert(1)">Hi <strong>there</strong><script>alert(1)</script></p><img src=x onerror="alert(1)">',
      contentType: 'html',
      extensions,
    })

    expect(html).toBe('<p>Hi <strong>there</strong></p>')
  })
})
