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
  /** Floated (left/right): it stays put and a ghost follows the pointer, see `floatTargetPos` */
  isFloating: boolean
  /** Where in the node it was grabbed, from its left edge: that spot stays under the pointer */
  grabX: number
  dropTarget?: number
  ghost?: HTMLElement
  ghostOffset?: { x: number, y: number }
  /** Where the floated node will land: an outline of its size at the side of the target paragraph */
  preview?: HTMLElement
  size?: { width: number, height: number }
}

const DRAG_THRESHOLD = 4
const WORD_CHAR = /[\p{L}\p{N}_'’-]/u

export const liveDragKey = new PluginKey<ILiveDragState>('wysiwygLiveDrag')

/**
 * Drags inline atoms (files, images) through the text instead of using the browser's drag and drop: the node
 * itself moves to the pointer once per frame, so the text reflows around it as it will after the drop, and the
 * whole drag is one undo step.
 *
 * A floated image is not where its position in the text is: it sits at the side of the paragraph it is anchored
 * in, so moving it live made it jump around away from the pointer. It stays put instead, a lifted copy of it
 * follows the pointer, an outline shows where it will land (the side of the paragraph under the pointer), and the
 * drop anchors it at that paragraph's start. Neither touches the document until the drop, so nothing reflows and
 * nothing re-renders while dragging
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

      function isFloated(node: PMNode) {
        return node.attrs.float === 'left' || node.attrs.float === 'right'
      }

      // The textblock under the pointer, for a floated node: its content start, where the node will anchor
      function floatTargetPos(view: EditorView, x: number, y: number) {
        const coords = view.posAtCoords({ left: x, top: y })

        if (!coords || !drag) {
          return
        }

        const $pos = view.state.doc.resolve(coords.pos)

        for (let depth = $pos.depth; depth >= 0; depth--) {
          const node = $pos.node(depth)

          if (node.inlineContent) {
            return node.type.contentMatch.matchType(drag.node.type)
              ? $pos.start(depth)
              : undefined
          }
        }
      }

      // Shows where a floated node will land; keeps the last target while the pointer is between paragraphs, so
      // the outline does not flicker
      function setDropTarget(view: EditorView, start: number | undefined) {
        if (!drag || start === undefined) {
          return
        }

        drag.dropTarget = start
        placePreview(view)
      }

      function placePreview(view: EditorView) {
        if (!drag?.preview || !drag.size || drag.dropTarget === undefined) {
          return
        }

        const blockDom = view.nodeDOM(view.state.doc.resolve(drag.dropTarget).before())

        if (!(blockDom instanceof HTMLElement)) {
          return
        }

        const rect = blockDom.getBoundingClientRect()
        const { width, height } = drag.size
        const left = drag.node.attrs.float === 'left'
          ? rect.left
          : rect.right - width

        drag.preview.style.transform = `translate3d(${left}px, ${rect.top}px, 0)`
        drag.preview.style.width = `${width}px`
        drag.preview.style.height = `${height}px`
        drag.preview.hidden = false
      }

      // The image itself, lifted: same size, held where it was grabbed
      function createGhost(view: EditorView, x: number, y: number) {
        if (!drag) {
          return
        }

        const nodeDom = view.nodeDOM(drag.pos)
        const img = nodeDom instanceof Element
          ? nodeDom.querySelector('img')
          : null

        if (!img) {
          return
        }

        const rect = img.getBoundingClientRect()
        const doc = view.dom.ownerDocument
        const ghost = img.cloneNode() as HTMLImageElement
        const preview = doc.createElement('div')

        ghost.removeAttribute('width')
        ghost.removeAttribute('height')
        ghost.removeAttribute('style')
        ghost.className = 'wysiwyg-drag-ghost'
        ghost.style.width = `${rect.width}px`
        ghost.style.height = `${rect.height}px`

        preview.className = 'wysiwyg-drop-preview'
        preview.hidden = true

        drag.size = { width: rect.width, height: rect.height }
        drag.ghostOffset = { x: x - rect.left, y: y - rect.top }
        drag.ghost = ghost
        drag.preview = preview
        doc.body.append(preview, ghost)
        moveGhost(x, y)
      }

      function moveGhost(x: number, y: number) {
        if (drag?.ghost && drag.ghostOffset) {
          drag.ghost.style.transform = `translate3d(${x - drag.ghostOffset.x}px, ${y - drag.ghostOffset.y}px, 0)`
        }
      }

      function removeGhost() {
        drag?.ghost?.remove()
        drag?.preview?.remove()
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

      // A position in text near the pointer: in the gap between two blocks, the closest line above or below
      function textPosAtCoords(view: EditorView, x: number, y: number) {
        for (const dy of [0, 8, -8, 16, -16]) {
          const coords = view.posAtCoords({ left: x, top: y + dy })

          if (coords && view.state.doc.resolve(coords.pos).parent.inlineContent) {
            return coords.pos
          }
        }
      }

      // The position the node would move to for the pointer at `x`, `y`, if any
      function targetPos(view: EditorView, x: number, y: number) {
        if (!drag) {
          return
        }

        // Over the node itself: stay put, so the node does not jitter between its own edges
        const nodeDom = view.nodeDOM(drag.pos)
        const rect = nodeDom instanceof Element
          ? nodeDom.getBoundingClientRect()
          : undefined

        if (rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
          return
        }

        // The node's left edge goes where the text is, so the spot it was grabbed at stays under the pointer.
        // Text after the node on its line moves back by the node's width once the node leaves, so look that far on
        let left = x - drag.grabX

        if (rect && left > rect.left && y >= rect.top && y <= rect.bottom) {
          left += rect.width
        }

        const coords = textPosAtCoords(view, left, y)

        if (coords === undefined) {
          return
        }

        const target = snapToWordBoundary(view, coords)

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

          if (drag.isFloating) {
            createGhost(view, event.clientX, event.clientY)
          }
        }

        if (drag.isFloating) {
          moveGhost(event.clientX, event.clientY)
        }

        drag.frame ??= requestAnimationFrame(() => {
          if (!drag) {
            return
          }

          drag.frame = undefined

          if (drag.isFloating) {
            setDropTarget(view, floatTargetPos(view, drag.lastX, drag.lastY))

            return
          }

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

        const { isMoving, startPos, pos, node, frame, isFloating } = drag
        // Where the outline showed it would land
        const dropTarget = isFloating
          ? floatTargetPos(view, event.clientX, event.clientY) ?? drag.dropTarget
          : undefined

        removeGhost()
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

        // A floated node never moved: it anchors at the start of the paragraph it was dropped on
        if (isFloating) {
          setDragging(view, null)

          const $from = view.state.doc.resolve(pos)
          const isSameAnchor = dropTarget === undefined || (dropTarget === $from.start() && $from.parentOffset === 0)

          if (isSameAnchor) {
            view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))

            return
          }

          const tr = view.state.tr
          tr.delete(pos, pos + node.nodeSize)
          const insertAt = tr.mapping.map(dropTarget)
          tr.insert(insertAt, node)
          tr.setSelection(NodeSelection.create(tr.doc, insertAt))
          view.dispatch(tr)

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
          // Controls inside the node view (a resize handle, menus) have their own gestures
          || target?.closest('button, input, textarea, select, [data-no-drag], [contenteditable="true"]:not(.ProseMirror)')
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
          isFloating: isFloated(found.node),
          grabX: event.clientX - dom.getBoundingClientRect().left,
        }

        const doc = view.dom.ownerDocument
        const move = (e: PointerEvent) => onPointerMove(view, e)
        const up = (e: PointerEvent) => onPointerUp(view, e)
        const key = (e: KeyboardEvent) => {
          // Escape puts the node back where the drag started
          if (e.key === 'Escape' && drag) {
            e.preventDefault()
            const { pos, startPos, node } = drag
            removeGhost()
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

        // The outline is fixed to the viewport; a scroll moves the paragraph under it
        const scroll = () => placePreview(view)

        cleanup = () => {
          doc.removeEventListener('scroll', scroll, true)
          doc.removeEventListener('pointermove', move)
          doc.removeEventListener('pointerup', up)
          doc.removeEventListener('pointercancel', up)
          doc.removeEventListener('keydown', key, true)
          cleanup = () => {}
        }

        doc.addEventListener('scroll', scroll, true)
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
                removeGhost()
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
