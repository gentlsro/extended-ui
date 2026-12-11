import { Extension } from '@tiptap/vue-3'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

import { WYSIWYG_FREE_WRAP_DRAG_META, wysiwygImageFloat, wysiwygImageFreeX } from '../functions/wysiwyg-image-layout'
import { wysiwygTextLines } from '../functions/wysiwyg-text-lines'
import { liveDragKey } from './live-drag'

type IGap = {
  pos: number
  width: number
  /** A gap alone on its line, as tall as the rest of the image: what follows it does not fit beside the image */
  height?: number
  /** The top of the line it is on, while it is laid out */
  top?: number
}
type ISpacer = { pos: number, height: number }
type IRect = { left: number, right: number, top: number, bottom: number }
type ILine = IRect

type IObstacle = IRect & {
  pos: number
  /** The image; none for the image being dragged, which is drawn by the drag */
  el?: HTMLElement
  isPlaced: boolean
  /** The image being dragged: where the pointer has it, not tied to a line */
  isDragged?: boolean
  /** Its stretch of text was laid out */
  isWalked?: boolean
  /** First line used for the drag preview, measured relative to the editor. */
  line?: { pos: number, top: number }
}

type IBand = {
  from: number
  to: number
  /** A change since the last layout is in it: its lines are laid out again, and only those */
  isDirty?: boolean
  /** The image being dragged reaches it: laid out again whenever it moves */
  isDrag?: boolean
}

/**
 * The left and right of the text, and where the editor was when the measures were taken: everything is measured
 * against the window, and the editor itself can move while the gaps go in (one centered in its container moves up as
 * it grows), so the images' boxes move along with it, see `followEditor`
 */
type IBounds = { contentLeft: number, contentRight: number, x: number, y: number }

/** Horizontal offset in the editor and vertical position under the pointer. */
export type IFreeWrapDrag = {
  left: number
  viewportTop: number
  width: number
  height: number
  onLine: (pos: number) => void
}

type ILayout = {
  gaps: IGap[]
  spacers: ISpacer[]
  /**
   * The stretches of text the images reach, each from the block an image is in to the last block beside it. A
   * change in one of them (or one that brings in a free image) needs a new layout; a change anywhere else moves no
   * text next to an image (an image moves along with the block it is in), so typing there costs no layout
   */
  bands: IBand[]
  /** Everything is laid out again: a change brought in a free image, or the layout has not run yet */
  isFull: boolean
  /** The gaps and spacers as decorations, kept with the state so a change maps them instead of making them again */
  decorations: DecorationSet
  /** The image being dragged, which the text makes room for while it moves (`WYSIWYG_FREE_WRAP_DRAG_META`) */
  drag: IFreeWrapDrag | null
  isDragDirty: boolean
}

type ILayoutMeta = Omit<ILayout, 'decorations' | 'drag' | 'isDragDirty'>

/** Space kept between a free image and the text around it */
const MARGIN = 8
/** A side of a free image narrower than this gets no text, as in Word: the line goes on past the image */
const MIN_SIDE = 120
/** Blocks that do not wrap: they start below a free image instead of running under it */
const NON_WRAPPING = new Set([
  'codeBlock',
  'horizontalRule',
  'details',
  'table',
])

export const freeWrapKey = new PluginKey<ILayout>('wysiwygFreeWrap')

/**
 * Text on both sides of an image: a free image (`float: 'free'`) is drawn over the text, at its spot across the
 * text (`freeX`), from the line its position in the text is on. Every line it crosses gets a gap the image's width
 * where the line reaches it, so the text jumps over the image and goes on on the other side.
 *
 * The browser cannot split one line around a box (CSS Exclusions never shipped), and laying the text out ourselves
 * (as Pretext does) would mean rebuilding the caret, selection and typing. A gap is a non-editable widget in the
 * line instead: the browser keeps doing the text, and only the gaps' widths are worked out here, line by line from
 * the top. A gap only moves the text after it, so the lines above stay put and one pass settles.
 */
export function freeWrap() {
  return Extension.create({
    name: 'wysiwygFreeWrap',

    addProseMirrorPlugins() {
      return [
        new Plugin<ILayout>({
          key: freeWrapKey,

          state: {
            init: () => ({
              gaps: [],
              spacers: [],
              bands: [],
              isFull: true,
              decorations: DecorationSet.empty,
              drag: null,
              isDragDirty: false,
            }),
            apply: (tr, current, _oldState, newState) => {
              const layout = tr.getMeta(freeWrapKey) as ILayoutMeta | undefined

              if (layout) {
                return {
                  ...layout,
                  decorations: decorationsOf(newState.doc, layout),
                  drag: current.drag,
                  isDragDirty: false,
                }
              }

              const drag = tr.getMeta(WYSIWYG_FREE_WRAP_DRAG_META) as IFreeWrapDrag | null | undefined
              const value = drag === undefined
                ? current
                : { ...current, drag, isDragDirty: true }

              if (!tr.docChanged) {
                return value
              }

              const reach = reachesImages(tr, value, newState)

              // Until the next layout, the gaps move with the text
              return {
                gaps: value.gaps.map(gap => ({
                  ...gap,
                  pos: tr.mapping.map(gap.pos),
                })),
                spacers: value.spacers.map(spacer => ({
                  ...spacer,
                  pos: tr.mapping.map(spacer.pos),
                })),
                bands: value.bands.map((band, index) => ({
                  ...band,
                  from: tr.mapping.map(band.from, -1),
                  to: tr.mapping.map(band.to, 1),
                  isDirty: band.isDirty || reach.bands.has(index),
                })),
                isFull: value.isFull || reach.isFull,
                decorations: value.decorations.map(tr.mapping, tr.doc),
                drag: value.drag,
                isDragDirty: value.isDragDirty,
              }
            },
          },

          props: {
            decorations: state => freeWrapKey.getState(state)?.decorations,
          },

          view: view => {
            let isScheduled = false
            let isLayingOut = false
            let lastWidth = view.dom.clientWidth
            let force = false

            function schedule() {
              if (isScheduled) {
                return
              }

              isScheduled = true

              // Before the browser paints, so the text never shows under the image for a frame
              queueMicrotask(() => {
                isScheduled = false

                if (view.isDestroyed || view.composing || !(isDirty(view.state) || force)) {
                  return
                }

                const isFull = force

                force = false
                isLayingOut = true

                try {
                  layOut(view, isFull)
                } finally {
                  isLayingOut = false
                }
              })
            }

            // A wider or narrower editor wraps the text differently
            const resizeObserver = new ResizeObserver(() => {
              if (view.dom.clientWidth !== lastWidth) {
                lastWidth = view.dom.clientWidth
                relayout()
              }
            })

            // Anything that lays the text out again (the width, the fonts) needs a new layout, even with no change
            const relayout = () => {
              force = true
              schedule()
            }

            resizeObserver.observe(view.dom)
            view.dom.ownerDocument.fonts?.ready.then(relayout)
            relayout()

            return {
              update(view, prevState) {
                if (isLayingOut) {
                  return
                }

                const isLiftChanged = liveDragKey.getState(view.state)?.isLifted
                  !== liveDragKey.getState(prevState)?.isLifted

                // A lifted image is out of the text until it is dropped: the text closes up where it was
                if (isLiftChanged) {
                  relayout()
                } else if (isDirty(view.state)) {
                  schedule()
                }
              },
              destroy() {
                resizeObserver.disconnect()
              },
            }
          },
        }),
      ]
    },
  })
}

function isDirty(state: EditorState) {
  const layout = freeWrapKey.getState(state)

  return !!layout && (layout.isFull || layout.isDragDirty || layout.bands.some(band => band.isDirty))
}

// What a change moves next to the free images: the stretches it is in (`bands`, by index) need a new layout, and one
// that brings a free image in from outside them (pasted, moved there, or an image set to free) needs a full one
function reachesImages(tr: Transaction, layout: ILayout, state: EditorState) {
  const size = state.doc.content.size
  const bands = new Set<number>()
  let isFull = false

  tr.steps.forEach((step, index) => {
    // The range the step changes, in the document it applies to: a replace or a mark change has `from` and `to`,
    // an attribute change has `pos`
    const raw = step as unknown as { from?: number, to?: number, pos?: number }
    const start = raw.from ?? raw.pos ?? 0
    const stop = raw.to ?? start + 1
    const before = tr.mapping.slice(0, index)

    layout.bands.forEach((band, bandIndex) => {
      if (stop >= before.map(band.from, -1) && start <= before.map(band.to, 1)) {
        bands.add(bandIndex)
      }
    })

    // The same range in the final document, with what the step put there
    const after = tr.mapping.slice(index)
    const from = Math.min(after.map(start, -1), size)
    const to = Math.min(Math.max(after.map(stop, 1), from), size)

    state.doc.nodesBetween(from, to, (node, pos) => {
      const isFree = node.type.name === 'wysiwygImage' && wysiwygImageFloat(node.attrs) === 'free'

      if (isFree && !layout.bands.some((band, bandIndex) => {
        return bands.has(bandIndex) && pos >= tr.mapping.map(band.from, -1) && pos < tr.mapping.map(band.to, 1)
      })) {
        isFull = true
      }

      return !isFull
    })
  })

  return { bands, isFull }
}

function decorationsOf(doc: PMNode, layout: ILayoutMeta) {
  if (!layout.gaps.length && !layout.spacers.length) {
    return DecorationSet.empty
  }

  return DecorationSet.create(doc, [
    ...layout.gaps.map(({ pos, width, height }) => Decoration.widget(pos, () => createGap(width, height), {
      side: -1,
      key: `gap:${width}:${height ?? ''}`,
      ignoreSelection: true,
    })),
    ...layout.spacers.map(({ pos, height }) => Decoration.widget(pos, () => createSpacer(height), {
      side: -1,
      key: `spacer:${height}`,
      ignoreSelection: true,
    })),
  ])
}

function createGap(width: number, height?: number) {
  const el = document.createElement('span')

  el.className = 'wysiwyg-free-gap'
  el.style.width = `${width}px`

  if (height) {
    el.style.height = `${height}px`
    el.style.verticalAlign = 'top'
  }

  el.contentEditable = 'false'

  return el
}

function createSpacer(height: number) {
  const el = document.createElement('div')

  el.className = 'wysiwyg-free-spacer'
  el.style.height = `${height}px`
  el.contentEditable = 'false'

  return el
}

function setLayout(view: EditorView, layout: ILayoutMeta) {
  const meta: ILayoutMeta = {
    gaps: [...layout.gaps],
    spacers: [...layout.spacers],
    bands: layout.bands.map(band => ({
      from: band.from,
      to: band.to,
      isDrag: band.isDrag,
    })),
    isFull: false,
  }

  view.dispatch(view.state.tr
    .setMeta(freeWrapKey, meta)
    .setMeta('addToHistory', false)
    .setMeta('preventUpdate', true))
}

function freeImagesOf(state: EditorState) {
  const lifted = liveDragKey.getState(state)
  const images: { pos: number, node: PMNode }[] = []

  state.doc.descendants((node, pos) => {
    if (node.type.name === 'wysiwygImage' && wysiwygImageFloat(node.attrs) === 'free') {
      // The image being dragged is out of the text until it is dropped
      if (!(lifted?.isLifted && lifted.pos === pos)) {
        images.push({ pos, node })
      }
    }
  })

  return images
}

// The line an inline position is on, read from the text next to it (the image there is drawn elsewhere). The text
// after it first: an image dropped at the start of a line has the end of the line above before it
function lineOfPos(view: EditorView, pos: number, lines: ILine[]) {
  const $pos = view.state.doc.resolve(pos)
  const candidates: [number, -1 | 1][] = []
  const after = $pos.nodeAfter
    ? pos + $pos.nodeAfter.nodeSize
    : pos

  if (view.state.doc.resolve(after).nodeAfter) {
    candidates.push([after, 1])
  }

  if ($pos.nodeBefore) {
    candidates.push([pos, -1])
  }

  for (const [at, side] of candidates) {
    const coords = view.coordsAtPos(at, side)
    const mid = (coords.top + coords.bottom) / 2
    const line = lines.find(l => mid >= l.top && mid <= l.bottom)

    if (line) {
      return line
    }
  }

  return lines[0]
}

// Where the text block's text starts (its padding and indent), for a line that starts with a gap
function textLeftOf(el: HTMLElement) {
  const rect = el.getBoundingClientRect()
  const style = getComputedStyle(el)

  return rect.left + Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.textIndent || '0')
}

function layOut(view: EditorView, isFull: boolean) {
  const drag = freeWrapKey.getState(view.state)?.drag
  if (!drag) {
    layOutPass(view, { isFull })

    return
  }

  // Wrapping can recenter the editor. Measure again against its settled top
  // before painting, keeping the ghost fixed. Two adjacent lines can each
  // move the other under the pointer, so stop on a cycle and use the closer one.
  const tried = new Set<number>()
  let best: { offset: number, distance: number } | undefined
  let line: IObstacle['line']
  let offset = 0

  for (let pass = 0; pass < 3; pass++) {
    const next = drag.viewportTop - view.dom.getBoundingClientRect().top
    if (tried.has(next)) {
      break
    }

    offset = next
    tried.add(offset)
    line = layOutPass(view, { isFull: pass === 0 && isFull, offset })
    if (!line) {
      break
    }

    const distance = Math.abs(view.dom.getBoundingClientRect().top + line.top - drag.viewportTop)
    if (!best || distance < best.distance) {
      best = { offset, distance }
    }
  }

  if (best && best.offset !== offset) {
    line = layOutPass(view, { isFull: false, offset: best.offset })
  }
  if (line) {
    drag.onLine(line.pos)
  }
}

// Lays out the text beside the free images again: all of it (`isFull`, or after a change that brought one in), or
// only the stretches a change was in (or `only` these). The rest keeps its gaps
function layOutPass(view: EditorView, options: { isFull: boolean, only?: IBand[], offset?: number }): IObstacle['line'] {
  const { isFull, only, offset } = options
  const current = freeWrapKey.getState(view.state)

  if (!current) {
    return
  }

  const isAll = isFull || current.isFull
  const dirty = isAll
    ? []
    : only ?? current.bands.filter(band => band.isDirty || band.isDrag)
  const isIn = (pos: number) => dirty.some(band => pos >= band.from && pos <= band.to)
  const isRedone = (band: IBand) => dirty.some(other => other.from === band.from && other.to === band.to)

  // Start from the text without those gaps: where each image sits depends on the lines above it only
  const layout: ILayoutMeta = isAll
    ? {
        gaps: [],
        spacers: [],
        bands: [],
        isFull: false,
      }
    : {
        gaps: current.gaps.filter(gap => !isIn(gap.pos)),
        spacers: current.spacers.filter(spacer => !isIn(spacer.pos)),
        bands: current.bands.filter(band => !isRedone(band)),
        isFull: false,
      }

  setLayout(view, layout)

  const images = freeImagesOf(view.state).filter(image => isAll || isIn(image.pos))
  if (!images.length && !current.drag) {
    return
  }

  const dom = view.dom
  const box = dom.getBoundingClientRect()
  const style = getComputedStyle(dom)
  const contentLeft = box.left + Number.parseFloat(style.paddingLeft)
  const contentRight = box.right - Number.parseFloat(style.paddingRight)

  // The images, not yet placed: each is placed when the walk reaches the line it is on
  const obstacles: IObstacle[] = []

  // The image being dragged is where the pointer has it, from the block under its top edge
  if (current.drag && !isNil(offset)) {
    const left = box.left + current.drag.left
    const top = box.top + offset
    const at = view.posAtCoords({
      left: contentLeft + 1,
      top: Math.max(box.top + 1, top + 1),
    })

    if (at) {
      obstacles.push({
        pos: at.pos,
        isPlaced: true,
        isDragged: true,
        left,
        right: left + current.drag.width,
        top,
        bottom: top + current.drag.height,
      })
    }
  }

  for (const { pos, node } of images) {
    const el = view.nodeDOM(pos)

    if (!(el instanceof HTMLElement)) {
      continue
    }

    const rect = el.getBoundingClientRect()
    const width = Math.min(rect.width, contentRight - contentLeft)
    const left = contentLeft + wysiwygImageFreeX(node.attrs.freeX) * (contentRight - contentLeft - width)

    obstacles.push({
      pos,
      el,
      isPlaced: false,
      left,
      right: left + width,
      top: 0,
      bottom: rect.height,
    })
  }

  const kept = layout.bands.length

  // Hit tests (finding positions at a point) go through the images while they are worked around
  dom.classList.add('is-free-wrap-measuring')

  try {
    walkBlocks(view, obstacles, layout, {
      contentLeft,
      contentRight,
      x: box.left,
      y: box.top,
    })
  } finally {
    dom.classList.remove('is-free-wrap-measuring')
  }

  // A stretch grew into one that was kept: the images there reach each other's text, so both again, as one
  const fresh = layout.bands.slice(kept)
  const reached = layout.bands.slice(0, kept).filter(other => fresh.some(band => {
    return band.from < other.to && other.from < band.to
  }))

  if (!isAll && reached.length) {
    setLayout(view, layout)

    return layOutPass(view, {
      isFull: false,
      offset,
      only: [
        ...fresh,
        ...reached,
      ],
    })
  }

  // Keep where the images reach, for the next change to tell whether it needs a layout
  layout.bands.sort((a, b) => a.from - b.from)
  setLayout(view, layout)

  return obstacles.find(o => o.isDragged)?.line
}

function placeImage(obstacle: IObstacle, top: number) {
  const height = obstacle.bottom - obstacle.top

  obstacle.top = top
  obstacle.bottom = top + height
  obstacle.isPlaced = true

  if (!obstacle.el) {
    return
  }

  // Absolutely positioned against the text block it is in (see the styles), so a change above that block moves it
  // along without a new layout
  const parent = obstacle.el.offsetParent ?? obstacle.el.parentElement

  if (!parent) {
    return
  }

  const parentRect = parent.getBoundingClientRect()

  obstacle.el.style.setProperty('--free-left', `${obstacle.left - parentRect.left - parent.clientLeft}px`)
  obstacle.el.style.setProperty('--free-top', `${top - parentRect.top - parent.clientTop}px`)
}

// The text blocks (and blocks that do not wrap) from the one at `from` on, in order
function* blocksFrom(doc: PMNode, from: number): Generator<{ node: PMNode, pos: number }> {
  function* walk(node: PMNode, start: number): Generator<{ node: PMNode, pos: number }> {
    let pos = start

    for (let index = 0; index < node.childCount; index++) {
      const child = node.child(index)
      const end = pos + child.nodeSize

      if (end > from) {
        if (child.isTextblock || NON_WRAPPING.has(child.type.name)) {
          yield { node: child, pos }
        } else if (!child.isLeaf) {
          yield* walk(child, pos + 1)
        }
      }

      pos = end
    }
  }

  yield* walk(doc, 0)
}

// Moves the images' boxes (and the text's left and right) by as much as the editor moved since they were measured;
// returns how far it moved down, for the other measures still held
function followEditor(view: EditorView, obstacles: IObstacle[], bounds: IBounds) {
  const box = view.dom.getBoundingClientRect()
  const dx = box.left - bounds.x
  const dy = box.top - bounds.y

  if (!dx && !dy) {
    return 0
  }

  for (const obstacle of obstacles) {
    obstacle.left += dx
    obstacle.right += dx
    obstacle.top += dy
    obstacle.bottom += dy
  }

  bounds.contentLeft += dx
  bounds.contentRight += dx
  bounds.x = box.left
  bounds.y = box.top

  return dy
}

// Lays out the text beside the images, one stretch (band) at a time: from the block the next image is in, down to
// the first block below every image placed so far. The text between the stretches is not measured
function walkBlocks(
  view: EditorView,
  obstacles: IObstacle[],
  layout: ILayoutMeta,
  bounds: IBounds,
) {
  const { doc } = view.state
  const images = obstacles.flatMap(o => o.el ?? [])

  for (;;) {
    const next = obstacles
      .filter(o => !o.isPlaced || (o.isDragged && !o.isWalked))
      .sort((a, b) => a.pos - b.pos)[0]

    if (!next) {
      return
    }

    const band: IBand = { from: next.pos, to: next.pos }
    let isFirst = true
    const dragged = obstacles.find(o => o.isDragged)

    layout.bands.push(band)

    for (const { node, pos } of blocksFrom(doc, next.pos)) {
      const blockEnd = pos + node.nodeSize
      const el = view.nodeDOM(pos)

      if (!(el instanceof HTMLElement)) {
        continue
      }

      followEditor(view, obstacles, bounds)

      const placed = obstacles.filter(o => o.isPlaced)
      const rect = el.getBoundingClientRect()
      // An image of its own, or the dragged one reaching into it
      const hasPending = obstacles.some(o => !o.isPlaced && o.pos > pos && o.pos < blockEnd)
        || (dragged && !dragged.isWalked && dragged.top < rect.bottom && dragged.bottom > rect.top)
      // How far down the images that start above this block reach
      const reach = Math.max(-Infinity, ...placed.filter(o => o.top < rect.top).map(o => o.bottom))

      // Below every image placed so far, with no image of its own: the text from here does not reach them
      if (!isFirst && !hasPending && rect.top > reach + MARGIN) {
        break
      }

      if (isFirst) {
        band.from = pos
        isFirst = false
      }

      band.to = blockEnd
      if (dragged && dragged.top < rect.bottom && dragged.bottom > rect.top) {
        band.isDrag = true
        dragged.isWalked = true
      }

      // A block that does not wrap starts below the images it would run under
      if (!node.isTextblock || node.type.spec.code) {
        const below = Math.max(0, ...placed
          .filter(o => o.top < rect.bottom && o.bottom > rect.top && o.left < rect.right && o.right > rect.left)
          .map(o => o.bottom + MARGIN))

        if (below > rect.top) {
          const spacer = {
            pos,
            height: Math.ceil(below - rect.top),
          }

          layout.spacers.push(spacer)
          setLayout(view, layout)

          // Its margins collapse differently once the spacer is in: correct by what is left
          const offBy = below - el.getBoundingClientRect().top

          if (Math.abs(offBy) > 0.5) {
            spacer.height = Math.max(0, Math.ceil(spacer.height + offBy))
            setLayout(view, layout)
          }
        }

        continue
      }

      layOutTextBlock(view, {
        el,
        node,
        pos,
        obstacles,
        layout,
        bounds,
        images,
      })
    }

    // Its line was not found (it should not happen): it stays where it is, and the walk goes on to the next one
    if (!next.isPlaced && next.el) {
      placeImage(next, next.el.getBoundingClientRect().top)
    }

    next.isPlaced = true

    // A placed ghost may belong to a later stretch. Only consume it here if it started this walk,
    // including when it sits between blocks or past the last line.
    if (next.isDragged) {
      band.isDrag = true
    }
    next.isWalked = true
  }
}

function layOutTextBlock(view: EditorView, options: {
  el: HTMLElement
  node: PMNode
  pos: number
  obstacles: IObstacle[]
  layout: ILayoutMeta
  bounds: IBounds
  images: Element[]
}) {
  const { el, node, pos, obstacles, layout, bounds, images } = options
  const blockStart = pos + 1
  const blockEnd = pos + 1 + node.content.size
  // One character per position, inline nodes as one placeholder
  const text = node.textBetween(0, node.content.size, '￼', '￼')
  const preview = obstacles.find(o => o.isDragged)
  const anchored = obstacles.filter(o => !o.isPlaced && o.pos >= blockStart && o.pos < blockEnd)
  // Where the lines done so far end, against the editor's top (it can move while the gaps go in)
  let settled = -Infinity

  // Reading every range rect is expensive on long paragraphs. Only a decoration change
  // can invalidate these measurements during this synchronous walk.
  let measured: ILine[] | undefined
  const linesOfBlock = () => measured ??= wysiwygTextLines(el, images)
  const commitGaps = () => {
    measured = undefined
    setLayout(view, layout)
  }

  // The line now at the place of `line` (a gap before it moved the text on it)
  const lineAt = (line: ILine) => {
    return linesOfBlock().find(l => {
      return (l.top + l.bottom) / 2 > line.top && (l.top + l.bottom) / 2 < line.bottom
    }) ?? line
  }

  // Gaps on `line` for the images that cross it, left to right; false when what follows fits on neither side of one
  // and its gap took the rest of the image's height instead
  const addGaps = (from: ILine, crossing: IObstacle[]) => {
    const line = { ...from }

    for (const obstacle of crossing.sort((a, b) => a.left - b.left)) {
      const dy = followEditor(view, obstacles, bounds)

      line.top += dy
      line.bottom += dy

      const now = lineAt(line)
      const gap = gapFor(view, {
        line: now,
        obstacle,
        el,
        blockStart,
        blockEnd,
        text,
        bounds,
      })

      if (!gap) {
        continue
      }

      // What comes after the last gap fits on neither side of the image (a wide chip, a long word), so it went on
      // to this line: that gap's line takes the rest of the image's height, and it goes on below the image. (Two
      // gaps at one place on the same line are two images next to each other there)
      const last = layout.gaps.at(-1)

      if (last?.pos === gap.pos && !isNil(last.top) && last.top < now.top - bounds.y - 1) {
        last.width = Math.floor(bounds.contentRight - Math.max(textLeftOf(el), bounds.contentLeft)) - 1
        last.height = Math.ceil(obstacle.bottom + MARGIN - bounds.y - last.top)
        settled = last.top + last.height
        commitGaps()

        return false
      }

      // Its top against the editor's, which can move meanwhile
      layout.gaps.push({ ...gap, top: now.top - bounds.y })
      commitGaps()
    }

    return true
  }

  for (let guard = 0; guard < 500; guard++) {
    followEditor(view, obstacles, bounds)

    // By its middle: a taller chip on a line reaches up into the line above
    const line = linesOfBlock().find(l => (l.top + l.bottom) / 2 - bounds.y > settled)

    if (!line) {
      return
    }

    settled = line.bottom - bounds.y

    // Choose the line while walking the reflowed text, before the preview
    // itself can change which words are under its top edge.
    if (preview && !preview.line && (line.top + line.bottom) / 2 >= preview.top && line.top < preview.bottom) {
      placeImage(preview, line.top)
      preview.line = {
        pos: posOnLine(view, {
          line,
          x: -Infinity,
          from: blockStart,
          to: blockEnd,
        }),
        top: line.top - bounds.y,
      }
    }

    // First the images placed above: they decide what is left on this line
    const crossing = obstacles.filter(o => {
      return o.isPlaced && (!o.isDragged || o.line) && o.top < line.bottom && o.bottom > line.top
    })
    const gapCount = layout.gaps.length

    if (!addGaps(line, crossing)) {
      continue
    }

    if (anchored.every(o => o.isPlaced)) {
      if (obstacles.every(o => o.bottom <= line.bottom || !o.isPlaced)) {
        return
      }

      continue
    }

    // Then the images whose position is on what is left of it start at its top, and get their gaps on it too
    const dy = followEditor(view, obstacles, bounds)

    line.top += dy
    line.bottom += dy

    const now = lineAt(line)
    const lines = linesOfBlock()
    const starting = anchored.filter(o => !o.isPlaced && lineOfPos(view, o.pos, lines)?.top === now.top)

    for (const obstacle of starting) {
      placeImage(obstacle, now.top)
    }

    // The gaps go left to right: one for an image left of those already on the line moves the text after it, so
    // the line's gaps are made again, for all of its images
    if (starting.length) {
      if (layout.gaps.length !== gapCount) {
        layout.gaps.length = gapCount
        commitGaps()
      }

      addGaps(line, [
        ...crossing,
        ...starting,
      ])
    }
  }
}

/**
 * The first position in `from`..`to` at or past `x` on `line` (or the first one after the line), found from the
 * positions' coordinates instead of a hit test: a hit test makes the browser bring the paint state of the whole page
 * up to date, which on a long document costs more than the layout itself, and the layout asks for many of them
 */
function posOnLine(view: EditorView, options: { line: ILine, x: number, from: number, to: number }) {
  const { line, x } = options
  let low = options.from
  let high = options.to

  // Whether the character at `pos` comes before the point: on a line above, or on this line left of `x`
  const isBefore = (pos: number) => {
    const coords = view.coordsAtPos(pos, 1)
    const mid = (coords.top + coords.bottom) / 2

    if (mid < line.top) {
      return true
    }

    if (mid > line.bottom) {
      return false
    }

    return coords.left < x
  }

  while (low < high) {
    const mid = (low + high) >> 1

    if (isBefore(mid)) {
      low = mid + 1
    } else {
      high = mid
    }
  }

  return low
}

function gapFor(view: EditorView, options: {
  line: ILine
  obstacle: IObstacle
  el: HTMLElement
  blockStart: number
  blockEnd: number
  text: string
  bounds: IBounds
}) {
  const { line, obstacle, el, blockStart, blockEnd, text, bounds } = options
  const imageLeft = obstacle.left - MARGIN
  const imageRight = obstacle.right + MARGIN
  const textLeft = Math.max(textLeftOf(el), bounds.contentLeft)
  const isLeftFree = imageLeft - textLeft < MIN_SIDE

  // The text on this line stops before the image (unless the room left of it is to stay free)
  if (!isLeftFree && line.right <= imageLeft && line.left < imageLeft) {
    return
  }

  // The line is already past the image (a gap on it does that)
  if (line.left >= imageRight) {
    return
  }

  const lineStart = posOnLine(view, {
    line,
    x: -Infinity,
    from: blockStart,
    to: blockEnd,
  })
  let pos: number
  let left: number

  if (isLeftFree) {
    // Too little room on the left: that side stays free
    pos = lineStart
    left = line.left
  } else {
    const atImage = posOnLine(view, {
      line,
      x: imageLeft - 1,
      from: lineStart,
      to: blockEnd,
    })

    pos = Math.min(Math.max(atImage, lineStart), blockEnd)

    // Back to the start of that word, so it goes to the other side whole
    let offset = pos - blockStart

    while (offset > lineStart - blockStart && !/\s/.test(text[offset - 1] ?? ' ')) {
      offset--
    }

    pos = blockStart + offset
    left = pos === lineStart
      ? line.left
      : view.coordsAtPos(pos, -1).right
  }

  // Too little room on the right: the gap runs to the end of the line (a pixel short, or it wraps itself)
  const width = bounds.contentRight - imageRight < MIN_SIDE
    ? Math.floor(bounds.contentRight - left) - 1
    : Math.ceil(imageRight - left)

  if (width <= 0) {
    return
  }

  return { pos, width }
}
