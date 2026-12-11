import type { EditorView } from '@tiptap/pm/view'

type IRect = { left: number, right: number, top: number, bottom: number }

/**
 * The lines of a text block, top to bottom, from its boxes. The boxes of the `skip` elements (images drawn over the
 * text) are left out, but not the text under them
 */
export function wysiwygTextLines(el: HTMLElement, skip: Element[] = []) {
  const range = el.ownerDocument.createRange()
  const lines: IRect[] = []
  const skipped = skip.flatMap(element => {
    range.selectNode(element)

    return [
      ...range.getClientRects(),
    ]
  })
  const isSame = (a: IRect, b: IRect) => {
    return Math.abs(a.left - b.left) < 0.5 && Math.abs(a.right - b.right) < 0.5
      && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.bottom - b.bottom) < 0.5
  }

  range.selectNodeContents(el)

  for (const rect of range.getClientRects()) {
    if (rect.height < 2 || skipped.some(other => isSame(rect, other))) {
      continue
    }

    const mid = (rect.top + rect.bottom) / 2
    const line = lines.find(l => mid > l.top && mid < l.bottom)

    if (line) {
      line.top = Math.min(line.top, rect.top)
      line.bottom = Math.max(line.bottom, rect.bottom)
      line.left = Math.min(line.left, rect.left)
      line.right = Math.max(line.right, rect.right)
    } else {
      lines.push({
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      })
    }
  }

  return lines.sort((a, b) => a.top - b.top)
}

/**
 * The top of the line `pos` is on, from the text after it: where a free image whose position is `pos` starts (see
 * the `freeWrap` extension), so the drag outline shows it there
 */
export function wysiwygLineTopAt(view: EditorView, pos: number) {
  const $pos = view.state.doc.resolve(pos)
  const coords = view.coordsAtPos(pos, 1)
  const el = $pos.depth > 0
    ? view.nodeDOM($pos.before())
    : null

  if (!(el instanceof HTMLElement)) {
    return coords.top
  }

  // Without the free images drawn over the text
  const skip = [
    ...el.querySelectorAll('.wysiwyg-image-wrapper[data-layout="free"]'),
  ]
  const mid = (coords.top + coords.bottom) / 2

  return wysiwygTextLines(el, skip).find(line => mid >= line.top && mid <= line.bottom)?.top ?? coords.top
}
