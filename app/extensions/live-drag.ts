import { Extension } from '@tiptap/vue-3'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

type ILiveDragState = { pos: number } | null

type IDrag = {
  node: PMNode
  pos: number
  startPos: number
  startX: number
  startY: number
  isMoving: boolean
  frame?: number
  lastX: number
  lastY: number
}

const DRAG_THRESHOLD = 4
const WORD_CHAR = /[\p{L}\p{N}_'’-]/u

export const liveDragKey = new PluginKey<ILiveDragState>('wysiwygLiveDrag')

/**
 * Drags inline atoms (files, images) through the text instead of using the browser's drag and drop: the node
 * itself moves to the pointer once per frame, so the text reflows around it as it will after the drop, and the
 * whole drag is one undo step
 */
export function liveDrag(payload: {
  /** CSS selector of the node views that drag this way */
  selector: string
  /** Node types that drag this way */
  types: string[]
}) {
  const { selector, types } = payload

  return Extension.create({
    name: 'wysiwygLiveDrag',

    addProseMirrorPlugins() {
      let drag: IDrag | null = null

      function nodePosOf(view: EditorView, dom: Element) {
        const pos = view.posAtDOM(dom, 0)

        for (const candidate of [pos, pos - 1]) {
          const node = candidate >= 0
            ? view.state.doc.nodeAt(candidate)
            : null

          if (node && types.includes(node.type.name)) {
            return { pos: candidate, node }
          }
        }
      }

      // The moves during a drag stay out of the history and the model: the model updates once, on the drop
      function setDragging(view: EditorView, pos: number | null, tr = view.state.tr) {
        tr.setMeta(liveDragKey, pos === null
          ? null
          : { pos })
        tr.setMeta('addToHistory', false)
        tr.setMeta('preventUpdate', true)
        view.dispatch(tr)
      }

      // Never into the middle of a word: to whichever end of it is closer
      function snapToWordBoundary(view: EditorView, pos: number) {
        const $pos = view.state.doc.resolve(pos)

        if (!$pos.parent.inlineContent) {
          return pos
        }

        // One character per position: inline atoms read as a single placeholder
        const text = $pos.parent.textBetween(0, $pos.parent.content.size, undefined, '\uFFFC')
        const offset = $pos.parentOffset
        const isWordChar = (char?: string) => !!char && WORD_CHAR.test(char)

        if (!isWordChar(text[offset - 1]) || !isWordChar(text[offset])) {
          return pos
        }

        let start = offset
        let end = offset

        while (isWordChar(text[start - 1])) {
          start--
        }

        while (isWordChar(text[end])) {
          end++
        }

        return $pos.start() + (offset - start <= end - offset
          ? start
          : end)
      }

      // The position the node would move to for the pointer at `x`, `y`, if any
      function targetPos(view: EditorView, x: number, y: number) {
        if (!drag) {
          return
        }

        // Over the node itself: stay put, so the node does not jitter between its own edges
        const nodeDom = view.nodeDOM(drag.pos)

        if (nodeDom instanceof Element) {
          const rect = nodeDom.getBoundingClientRect()

          if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
            return
          }
        }

        const coords = view.posAtCoords({ left: x, top: y })

        if (!coords) {
          return
        }

        const target = snapToWordBoundary(view, coords.pos)

        if (target >= drag.pos && target <= drag.pos + drag.node.nodeSize) {
          return
        }

        return target
      }

      function moveTo(view: EditorView, target: number) {
        if (!drag) {
          return
        }

        const tr = view.state.tr
        tr.delete(drag.pos, drag.pos + drag.node.nodeSize)

        const insertAt = tr.mapping.map(target)
        const $insert = tr.doc.resolve(insertAt)

        if (!$insert.parent.inlineContent || !$insert.parent.type.contentMatch.matchType(drag.node.type)) {
          return
        }

        tr.insert(insertAt, drag.node)
        tr.setSelection(NodeSelection.create(tr.doc, insertAt))
        drag.pos = insertAt
        setDragging(view, insertAt, tr)
      }

      function onPointerMove(view: EditorView, event: PointerEvent) {
        if (!drag) {
          return
        }

        drag.lastX = event.clientX
        drag.lastY = event.clientY

        if (!drag.isMoving) {
          const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY)

          if (distance < DRAG_THRESHOLD) {
            return
          }

          drag.isMoving = true
          view.dom.classList.add('is-live-dragging')
          setDragging(view, drag.pos, view.state.tr.setSelection(NodeSelection.create(view.state.doc, drag.pos)))
        }

        drag.frame ??= requestAnimationFrame(() => {
          if (!drag) {
            return
          }

          drag.frame = undefined
          const target = targetPos(view, drag.lastX, drag.lastY)

          if (target !== undefined) {
            moveTo(view, target)
          }
        })
      }

      function onPointerUp(view: EditorView, event: PointerEvent) {
        if (!drag || event.button !== 0) {
          return
        }

        const { isMoving, startPos, pos, node, frame } = drag
        drag = null

        if (frame) {
          cancelAnimationFrame(frame)
        }

        cleanup()
        view.dom.classList.remove('is-live-dragging')
        view.focus()

        // A click: select the node
        if (!isMoving) {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))

          return
        }

        // The moves during the drag were left out of the history; put the node back and move it once, so undo
        // takes the whole drag back in one step. Without the node, the document before and after the drag is the
        // same, so `startPos` and `pos` need no mapping
        const revert = view.state.tr
        revert.delete(pos, pos + node.nodeSize)
        revert.insert(startPos, node)
        setDragging(view, null, revert)

        if (startPos !== pos) {
          const tr = view.state.tr
          const charAt = (at: number) => at >= 0 && at < tr.doc.content.size
            ? tr.doc.textBetween(at, at + 1, undefined, '\uFFFC')
            : ''

          tr.delete(startPos, startPos + node.nodeSize)

          // The gap it leaves keeps one space, not two
          if (charAt(startPos - 1) === ' ' && charAt(startPos) === ' ') {
            tr.delete(startPos, startPos + 1)
          }

          let insertAt = tr.mapping.slice(1).map(pos)
          tr.insert(insertAt, node)

          // And a space from the words around it where it lands
          if (WORD_CHAR.test(charAt(insertAt + node.nodeSize))) {
            tr.insertText(' ', insertAt + node.nodeSize)
          }

          if (WORD_CHAR.test(charAt(insertAt - 1))) {
            tr.insertText(' ', insertAt)
            insertAt++
          }

          tr.setSelection(NodeSelection.create(tr.doc, insertAt))
          view.dispatch(tr)
        } else {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, startPos)))
        }
      }

      let cleanup = () => {}

      function startDrag(view: EditorView, event: MouseEvent) {
        const target = event.target as Element | null
        const dom = target?.closest?.(selector)

        if (
          !dom
          || event.button !== 0
          || !view.editable
          || target?.closest('button, input, textarea, select, [contenteditable="true"]:not(.ProseMirror)')
        ) {
          return
        }

        const found = nodePosOf(view, dom)

        if (!found) {
          return
        }

        // Keep ProseMirror from starting a text selection; the drag (or the click) is ours
        event.preventDefault()

        drag = {
          node: found.node,
          pos: found.pos,
          startPos: found.pos,
          startX: event.clientX,
          startY: event.clientY,
          lastX: event.clientX,
          lastY: event.clientY,
          isMoving: false,
        }

        const doc = view.dom.ownerDocument
        const move = (e: PointerEvent) => onPointerMove(view, e)
        const up = (e: PointerEvent) => onPointerUp(view, e)
        const key = (e: KeyboardEvent) => {
          // Escape puts the node back where the drag started
          if (e.key === 'Escape' && drag) {
            e.preventDefault()
            const { pos, startPos, node } = drag
            drag = null
            cleanup()
            view.dom.classList.remove('is-live-dragging')

            const tr = view.state.tr
            tr.delete(pos, pos + node.nodeSize)
            tr.insert(startPos, node)
            tr.setSelection(NodeSelection.create(tr.doc, startPos))
            setDragging(view, null, tr)
          }
        }

        cleanup = () => {
          doc.removeEventListener('pointermove', move)
          doc.removeEventListener('pointerup', up)
          doc.removeEventListener('pointercancel', up)
          doc.removeEventListener('keydown', key, true)
          cleanup = () => {}
        }

        doc.addEventListener('pointermove', move)
        doc.addEventListener('pointerup', up)
        doc.addEventListener('pointercancel', up)
        doc.addEventListener('keydown', key, true)
      }

      return [
        new Plugin<ILiveDragState>({
          key: liveDragKey,

          state: {
            init: () => null,
            apply: (tr, value) => {
              const meta = tr.getMeta(liveDragKey) as ILiveDragState | undefined

              if (meta !== undefined) {
                return meta
              }

              return value
                ? {
                    pos: tr.mapping.map(value.pos),
                  }
                : null
            },
          },

          props: {
            decorations(state) {
              const value = liveDragKey.getState(state)
              const node = value
                ? state.doc.nodeAt(value.pos)
                : null

              if (!value || !node) {
                return null
              }

              return DecorationSet.create(state.doc, [
                Decoration.node(value.pos, value.pos + node.nodeSize, { class: 'is-live-dragged' }),
              ])
            },
          },

          // Node views stop mouse events, so ProseMirror's `handleDOMEvents` never sees a press on a file or an
          // image; listen on the editor's element in the capture phase instead
          view: editorView => {
            const onDragStart = (event: DragEvent) => {
              const target = event.target as Element | null

              // The browser's own drag of these nodes (or of the `img` inside) would duplicate them
              if (target?.closest?.(selector)) {
                event.preventDefault()
              }
            }

            const onMouseDown = (event: MouseEvent) => startDrag(editorView, event)

            editorView.dom.addEventListener('dragstart', onDragStart, true)
            editorView.dom.addEventListener('mousedown', onMouseDown, true)

            return {
              destroy: () => {
                cleanup()
                editorView.dom.removeEventListener('dragstart', onDragStart, true)
                editorView.dom.removeEventListener('mousedown', onMouseDown, true)
              },
            }
          },
        }),
      ]
    },
  })
}
