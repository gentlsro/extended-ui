import { Extension } from '@tiptap/vue-3'
import type { Node as PMNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

import {
  isInlineSizeImage,
  WYSIWYG_FREE_WRAP_DRAG_META,
  wysiwygImageFloat,
  wysiwygImageFreeX,
} from '../functions/wysiwyg-image-layout'
import type { IFreeWrapDrag } from './free-wrap'

type ILiveDragState = {
  pos: number
  /** Out of the layout while a ghost stands in for it, so the drop target is found in the layout after the drop */
  isLifted?: boolean
} | null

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
  /**
   * Nodes that would jump around if moved live stay put while a ghost follows the pointer, and land between two
   * words on the drop: floated images (`float`, at the side from that line on, an outline shows where) and bigger
   * images in the line of text (`inline`, a caret shows where)
   */
  ghostMode?: 'float' | 'inline' | 'free'
  /** Where in the node it was grabbed, from its left edge: that spot stays under the pointer */
  grabX: number
  dropTarget?: number
  ghost?: HTMLElement
  ghostOffset?: { x: number, y: number }
  /** Where the floated node will land: an outline of its size at the side of the target paragraph */
  preview?: HTMLElement
  size?: { width: number, height: number }
  /** Where the image is in its box (the padding around it), so the box follows the ghost */
  boxOffset?: { x: number, y: number }
}

const DRAG_THRESHOLD = 4
// What a drop does not split: a word with the punctuation around it, up to the spaces
const NON_SPACE = /[^\s\uFFFC]/u

export const liveDragKey = new PluginKey<ILiveDragState>('wysiwygLiveDrag')

/**
 * Drags inline atoms (files, images) through the text instead of using the browser's drag and drop: the node
 * itself moves to the pointer once per frame, so the text reflows around it as it will after the drop, and the
 * whole drag is one undo step.
 *
 * A floated image is not drawn where its position in the text is: it sits at the side, from the line of that
 * position on, so moving it live made it jump around away from the pointer. It stays put instead, a lifted copy
 * of it follows the pointer, an outline shows where it will land (the side of the line under the pointer), and the
 * drop puts it between the words there. Neither touches the document until the drop, so nothing reflows and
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
      function setDragging(view: EditorView, pos: number | null, tr = view.state.tr, isLifted = false) {
        tr.setMeta(liveDragKey, pos === null
          ? null
          : { pos, isLifted })

        // The text stops making room for a dragged free image
        if (pos === null) {
          tr.setMeta(WYSIWYG_FREE_WRAP_DRAG_META, null)
        }

        tr.setMeta('addToHistory', false)
        tr.setMeta('preventUpdate', true)
        view.dispatch(tr)
      }

      // The side a node floats to; a bigger image always floats, see `wysiwygImageFloat`
      function floatOf(node: PMNode) {
        return node.type.name === 'wysiwygImage'
          ? wysiwygImageFloat(node.attrs)
          : 'none'
      }

      function ghostModeOf(node: PMNode) {
        const float = floatOf(node)

        // Anywhere over the text: it lands where the outline is, from the line under its top edge
        if (float === 'free') {
          return 'free'
        }

        if (float !== 'none') {
          return 'float'
        }

        // A bigger image in the line: moving it live pushes the text under the pointer away
        if (node.type.name === 'wysiwygImage' && !isInlineSizeImage(node.attrs.height)) {
          return 'inline'
        }
      }

      // Between two words in the text under the pointer
      function blockTargetPos(view: EditorView, x: number, y: number) {
        const coords = textPosAtCoords(view, x, y)

        if (coords === undefined || !drag) {
          return
        }

        const target = snapToWordBoundary(view, coords)
        const $target = view.state.doc.resolve(target)

        if (!$target.parent.type.contentMatch.matchType(drag.node.type)) {
          return
        }

        return target
      }

      // A floated image sits at the side from the line it lands on, and the text after it fills the space beside it.
      // A free image sits over the text from the line nearest its top edge: its position in the text is the start of
      // that line
      function ghostTargetPos(view: EditorView, x: number, y: number) {
        if (drag?.ghostMode === 'free') {
          const box = ghostBox(x, y)

          if (!box) {
            return
          }

          // The line whose top is closest to the image's top, so it moves by at most half a line when it lands
          const contentLeft = contentBoxOf(view).left
          const lineHeight = Number.parseFloat(getComputedStyle(view.dom).lineHeight) || 20
          const coords = textPosAtCoords(view, contentLeft + 1, box.top + lineHeight / 2)

          if (coords === undefined) {
            return
          }

          const $target = view.state.doc.resolve(coords)

          return $target.parent.type.contentMatch.matchType(drag.node.type)
            ? wordStartOf(view, coords)
            : undefined
        }

        return blockTargetPos(view, x, y)
      }

      // The box (the image with its padding) of the ghost for the pointer at `x`, `y`
      function ghostBox(x: number, y: number) {
        if (!drag?.ghostOffset || !drag.boxOffset || !drag.size) {
          return
        }

        const left = x - drag.ghostOffset.x - drag.boxOffset.x
        const top = y - drag.ghostOffset.y - drag.boxOffset.y

        return {
          left,
          top,
          width: drag.size.width,
          height: drag.size.height,
        }
      }

      // Where a dragged free image is: the ghost's box (the image with its padding), kept inside the text across,
      // and where across the text that is (`freeX`)
      function freeBox(view: EditorView, x: number, y: number) {
        const box = ghostBox(x, y)

        if (!box) {
          return
        }

        const content = contentBoxOf(view)
        const room = Math.max(0, content.right - content.left - box.width)
        const left = Math.min(Math.max(box.left, content.left), content.left + room)
        // Preview the same precision stored in the document.
        const freeX = room > 0
          ? Math.round((left - content.left) / room * 1000) / 1000
          : 0

        return {
          ...box,
          left,
          freeX,
          wrapLeft: content.left + freeX * room,
        }
      }

      // Tells the `freeWrap` extension where the dragged free image is, so the text makes room for it there
      function publishFreeBox(view: EditorView) {
        const box = drag && freeBox(view, drag.lastX, drag.lastY)

        if (!drag || !box) {
          return
        }

        moveGhost(drag.lastX, drag.lastY, box.left)

        // The editor can move vertically when the text wraps. The ghost
        // stays under the pointer in viewport coordinates.
        const editor = view.dom.getBoundingClientRect()
        drag.dropTarget = undefined
        const preview: IFreeWrapDrag = {
          left: box.wrapLeft - editor.left,
          viewportTop: box.top,
          width: box.width,
          height: box.height,
          // Reuse the anchor measured before the gaps changed the line breaks.
          onLine(pos) {
            if (drag && view.state.doc.resolve(pos).parent.type.contentMatch.matchType(drag.node.type)) {
              drag.dropTarget = wordStartOf(view, pos)
            }
          },
        }

        view.dispatch(view.state.tr
          .setMeta(WYSIWYG_FREE_WRAP_DRAG_META, preview)
          .setMeta('addToHistory', false)
          .setMeta('preventUpdate', true))
      }

      // The editor's content box: a free image's place across the text is a share of it
      function contentBoxOf(view: EditorView) {
        const rect = view.dom.getBoundingClientRect()
        const style = getComputedStyle(view.dom)

        return {
          left: rect.left + Number.parseFloat(style.paddingLeft),
          right: rect.right - Number.parseFloat(style.paddingRight),
        }
      }

      // Back to the start of the word at `pos`, so a free image's position does not split a word
      function wordStartOf(view: EditorView, pos: number) {
        const $pos = view.state.doc.resolve(pos)
        const text = $pos.parent.textBetween(0, $pos.parent.content.size, undefined, '\uFFFC')
        let offset = $pos.parentOffset

        while (offset > 0 && NON_SPACE.test(text[offset - 1] ?? '')) {
          offset--
        }

        return $pos.start() + offset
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

        const caret = view.coordsAtPos(drag.dropTarget)

        // A caret where it will land in the line
        if (drag.ghostMode === 'inline') {
          drag.preview.style.transform = `translate3d(${caret.left - 1}px, ${caret.top}px, 0)`
          drag.preview.style.width = '3px'
          drag.preview.style.height = `${caret.bottom - caret.top}px`
          drag.preview.hidden = false

          return
        }

        const blockDom = view.nodeDOM(view.state.doc.resolve(drag.dropTarget).before())

        if (!(blockDom instanceof HTMLElement)) {
          return
        }

        // At the side of the paragraph, from the line it lands on; on the next line when it does not fit beside the
        // text before it on that one
        const rect = blockDom.getBoundingClientRect()
        const style = getComputedStyle(blockDom)
        const contentLeft = rect.left + Number.parseFloat(style.paddingLeft)
        const contentRight = rect.right - Number.parseFloat(style.paddingRight)
        const { width, height } = drag.size
        const fitsOnLine = caret.left - contentLeft + width <= contentRight - contentLeft
        const top = fitsOnLine
          ? caret.top
          : caret.bottom
        const left = floatOf(drag.node) === 'left'
          ? contentLeft
          : contentRight - width

        drag.preview.style.transform = `translate3d(${left}px, ${top}px, 0)`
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

        ghost.removeAttribute('width')
        ghost.removeAttribute('height')
        ghost.removeAttribute('style')
        ghost.className = drag.ghostMode === 'free'
          ? 'wysiwyg-drag-ghost is-free'
          : 'wysiwyg-drag-ghost'
        ghost.style.width = `${rect.width}px`
        ghost.style.height = `${rect.height}px`

        if (drag.ghostMode !== 'free') {
          const preview = doc.createElement('div')
          preview.className = drag.ghostMode === 'inline'
            ? 'wysiwyg-drop-caret'
            : 'wysiwyg-drop-preview'
          preview.hidden = true
          drag.preview = preview
          doc.body.append(preview)
        }

        // The outline takes the box the node takes in the text (the image with its padding)
        const box = (nodeDom as Element).getBoundingClientRect()

        drag.size = { width: box.width, height: box.height }
        drag.boxOffset = { x: rect.left - box.left, y: rect.top - box.top }
        drag.ghostOffset = { x: x - rect.left, y: y - rect.top }
        drag.ghost = ghost
        doc.body.append(ghost)
      }

      function moveGhost(x: number, y: number, boxLeft?: number) {
        if (!drag?.ghost || !drag.ghostOffset) {
          return
        }

        const left = boxLeft !== undefined && drag.boxOffset
          ? boxLeft + drag.boxOffset.x
          : x - drag.ghostOffset.x

        drag.ghost.style.transform = `translate3d(${left}px, ${y - drag.ghostOffset.y}px, 0)`
      }

      function removeGhost() {
        drag?.ghost?.remove()
        drag?.preview?.remove()
      }

      // Never into the middle of a word, nor between a word and its punctuation: to whichever space around it is
      // closer
      function snapToWordBoundary(view: EditorView, pos: number) {
        const $pos = view.state.doc.resolve(pos)

        if (!$pos.parent.inlineContent) {
          return pos
        }

        // One character per position: inline atoms read as a single placeholder
        const text = $pos.parent.textBetween(0, $pos.parent.content.size, undefined, '\uFFFC')
        const offset = $pos.parentOffset
        const isWordChar = (char?: string) => !!char && NON_SPACE.test(char)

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
          // The ghost copies the node's size, so before it leaves the layout
          if (drag.ghostMode) {
            createGhost(view, drag.startX, drag.startY)
          }

          setDragging(
            view,
            drag.pos,
            view.state.tr.setSelection(NodeSelection.create(view.state.doc, drag.pos)),
            !!drag.ghostMode,
          )
        }

        if (drag.ghostMode && drag.ghostMode !== 'free') {
          moveGhost(event.clientX, event.clientY)
        }

        scheduleMove(view)
      }

      function scheduleMove(view: EditorView) {
        if (!drag) {
          return
        }

        drag.frame ??= requestAnimationFrame(() => {
          if (!drag) {
            return
          }

          drag.frame = undefined

          // Wrap the text around the moving image.
          if (drag.ghostMode === 'free') {
            publishFreeBox(view)

            return
          }

          if (drag.ghostMode) {
            setDropTarget(view, ghostTargetPos(view, drag.lastX, drag.lastY))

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

        const pending = drag.frame !== undefined
        if (drag.frame !== undefined) {
          cancelAnimationFrame(drag.frame)
          drag.frame = undefined
        }

        if (drag.isMoving && drag.ghostMode === 'free'
          && (pending || drag.lastX !== event.clientX || drag.lastY !== event.clientY)) {
          // A fast release can beat both the lift layout and the next frame.
          // Let the lift settle before measuring the final pointer position,
          // then let freeWrap publish the line before removing the preview.
          const released = drag
          drag.lastX = event.clientX
          drag.lastY = event.clientY
          queueMicrotask(() => {
            if (drag !== released || view.isDestroyed) {
              return
            }

            publishFreeBox(view)
            queueMicrotask(() => {
              if (drag === released && !view.isDestroyed) {
                finishDrop(view, event)
              }
            })
          })

          return
        }

        finishDrop(view, event)
      }

      function finishDrop(view: EditorView, event: PointerEvent) {
        if (!drag) {
          return
        }

        const { isMoving, startPos, pos, node, ghostMode } = drag

        // A free image lands on the line under its top edge, where it is across the text. Others where the
        // outline showed
        const freeX = ghostMode === 'free'
          ? freeBox(view, event.clientX, event.clientY)?.freeX
          : undefined
        const dropTarget = ghostMode
          ? drag.dropTarget ?? ghostTargetPos(view, event.clientX, event.clientY)
          : undefined

        removeGhost()
        drag = null

        cleanup()
        view.dom.classList.remove('is-live-dragging')
        view.focus()

        // A click: select the node
        if (!isMoving) {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))

          return
        }

        // It never moved: it lands between the words it was dropped on, in one step
        if (ghostMode === 'free') {
          setDragging(view, null)

          if (dropTarget === undefined || freeX === undefined) {
            view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))

            return
          }

          view.dispatch(moveFreeNode(view, {
            node,
            from: pos,
            target: dropTarget,
            freeX,
          }))

          return
        }

        if (ghostMode) {
          setDragging(view, null)

          if (dropTarget === undefined || dropTarget === pos || dropTarget === pos + node.nodeSize) {
            view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))

            return
          }

          view.dispatch(moveNode(view, node, pos, dropTarget))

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
          // `pos` is where it is in the document without it, like `startPos`: in the document with it at
          // `startPos`, that is after it when it moves forward
          const target = pos > startPos
            ? pos + node.nodeSize
            : pos

          view.dispatch(moveNode(view, node, startPos, target))
        } else {
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, startPos)))
        }
      }

      // Moves `node` from `from` to `target` (a position in the current document) in one step, tidying the spaces
      // around the gap it leaves and the words it lands between
      function moveNode(view: EditorView, node: PMNode, from: number, target: number) {
        const tr = view.state.tr
        const charAt = (at: number) => at >= 0 && at < tr.doc.content.size
          ? tr.doc.textBetween(at, at + 1, undefined, '\uFFFC')
          : ''

        tr.delete(from, from + node.nodeSize)

        // The gap it leaves keeps one space, not two
        if (charAt(from - 1) === ' ' && charAt(from) === ' ') {
          tr.delete(from, from + 1)
        }

        let insertAt = tr.mapping.map(target)
        tr.insert(insertAt, node)

        // And a space from the text around it where it lands
        if (NON_SPACE.test(charAt(insertAt + node.nodeSize))) {
          tr.insertText(' ', insertAt + node.nodeSize)
        }

        if (NON_SPACE.test(charAt(insertAt - 1))) {
          tr.insertText(' ', insertAt)
          insertAt++
        }

        return tr.setSelection(NodeSelection.create(tr.doc, insertAt))
      }

      // Moves a free image to `target` (the start of a word) and to `freeX` across the text, in one step. It takes
      // no room in the line, so no spaces are added around it
      function moveFreeNode(view: EditorView, options: { node: PMNode, from: number, target: number, freeX: number }) {
        const { node, from, target } = options
        const freeX = wysiwygImageFreeX(options.freeX)
        const tr = view.state.tr
        const moved = node.type.create({ ...node.attrs, freeX }, null, node.marks)

        if (target === from || target === from + node.nodeSize) {
          tr.setNodeMarkup(from, undefined, moved.attrs)

          return tr.setSelection(NodeSelection.create(tr.doc, from))
        }

        const charAt = (at: number) => at >= 0 && at < tr.doc.content.size
          ? tr.doc.textBetween(at, at + 1, undefined, '\uFFFC')
          : ''

        tr.delete(from, from + node.nodeSize)

        if (charAt(from - 1) === ' ' && charAt(from) === ' ') {
          tr.delete(from, from + 1)
        }

        const insertAt = tr.mapping.map(target)

        tr.insert(insertAt, moved)

        return tr.setSelection(NodeSelection.create(tr.doc, insertAt))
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
          ghostMode: ghostModeOf(found.node),
          grabX: event.clientX - dom.getBoundingClientRect().left,
        }

        const doc = view.dom.ownerDocument
        const move = (e: PointerEvent) => onPointerMove(view, e)
        const up = (e: PointerEvent) => onPointerUp(view, e)
        const cancel = () => {
          if (!drag) {
            return
          }

          const { pos, startPos, node, frame } = drag

          if (frame !== undefined) {
            cancelAnimationFrame(frame)
          }

          removeGhost()
          drag = null
          cleanup()
          view.dom.classList.remove('is-live-dragging')

          const tr = view.state.tr

          if (pos !== startPos) {
            tr.delete(pos, pos + node.nodeSize)
            tr.insert(startPos, node)
          }

          tr.setSelection(NodeSelection.create(tr.doc, startPos))
          setDragging(view, null, tr)
        }

        const key = (e: KeyboardEvent) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            cancel()
          }
        }

        // The outline is fixed to the viewport; a scroll moves the paragraph under it (and the text under a dragged
        // free image)
        const scroll = () => {
          if (drag?.ghostMode === 'free' && drag.isMoving) {
            scheduleMove(view)
          } else {
            placePreview(view)
          }
        }

        // The gaps can change the height and move a centered editor. Feeding
        // that change back into the preview can alternate between two lines.
        let width = view.dom.clientWidth
        const resize = drag.ghostMode === 'free'
          ? new ResizeObserver(() => {
              if (width !== view.dom.clientWidth) {
                width = view.dom.clientWidth
                scroll()
              }
            })
          : undefined

        resize?.observe(view.dom)

        cleanup = () => {
          resize?.disconnect()
          doc.removeEventListener('scroll', scroll, true)
          doc.removeEventListener('pointermove', move)
          doc.removeEventListener('pointerup', up)
          doc.removeEventListener('pointercancel', cancel)
          doc.removeEventListener('keydown', key, true)
          cleanup = () => {}
        }

        doc.addEventListener('scroll', scroll, true)
        doc.addEventListener('pointermove', move)
        doc.addEventListener('pointerup', up)
        doc.addEventListener('pointercancel', cancel)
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
                    ...value,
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
                Decoration.node(value.pos, value.pos + node.nodeSize, {
                  class: value.isLifted
                    ? 'is-live-dragged is-lifted'
                    : 'is-live-dragged',
                }),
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
                if (drag?.frame !== undefined) {
                  cancelAnimationFrame(drag.frame)
                }

                removeGhost()
                drag = null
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
