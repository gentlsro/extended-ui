import type { Editor } from '@tiptap/vue-3'

export function replaceElement(payload: {
  editor: Editor
  selector: string
  content: string
}) {
  const { editor, selector, content } = payload

  const domEl = editor?.view?.dom
  const element = domEl?.querySelector(selector)

  if (element) {
    element.replaceWith(content)
  }
}
