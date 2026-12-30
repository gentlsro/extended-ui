import type { Editor } from '@tiptap/core'
import { DOMSerializer } from '@tiptap/pm/model'
import type { DOMOutputSpec, Node as ProseMirrorNode } from '@tiptap/pm/model'

import type { IWysiwygMention } from '../types/wysiwyg-mention.type'

import { getWysiwygMentionStoredText } from './wysiwyg-mention-text'

/**
 * Editor HTML where mentions with a `text` config are written in their text form
 * (e.g. `{{ user.value.name }}`) instead of a `<span>`
 *
 * The editor view itself keeps the `<span>`, as ProseMirror needs an element there
 */
export function getWysiwygHtmlWithMentionText(
  editor: Editor,
  mentions: IWysiwygMention[],
  doc: ProseMirrorNode = editor.state.doc,
): string {
  if (doc === editor.state.doc && !mentions.some(mention => mention.text)) {
    return editor.getHTML()
  }

  const base = DOMSerializer.fromSchema(editor.schema)
  const mentionToDom = base.nodes.mention
  const nodes = { ...base.nodes }

  if (mentionToDom) {
    nodes.mention = node => {
      const text = getWysiwygMentionStoredText(node.attrs, mentions)

      // `renderSpec` accepts any DOM node; the typings only allow elements
      return text === undefined
        ? mentionToDom(node)
        : document.createTextNode(text) as unknown as DOMOutputSpec
    }
  }

  const serializer = new DOMSerializer(nodes, base.marks)

  const container = document.createElement('div')
  container.appendChild(serializer.serializeFragment(doc.content))

  return container.innerHTML
}
