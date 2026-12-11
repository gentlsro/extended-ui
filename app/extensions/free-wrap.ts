import { Extension } from '@tiptap/vue-3'
import type { Node as PMNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { EditorState, Transaction } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

import { wysiwygImageFloat, wysiwygImageFreeX } from '../functions/wysiwyg-image-layout'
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
  el: HTMLElement
  isPlaced: boolean
}

type IBand = { from: number, to: number }

type ILayout = {
  gaps: IGap[]
  spacers: ISpacer[]
  /**
   * The stretches of text the images reach, each from the block an image is in to the last block beside it. A
   * change in one of them (or one that brings in a free image) needs a new layout; a change anywhere else moves no
   * text next to an image (an image moves along with the block it is in), so typing there costs no layout
   */
  bands: IBand[]
  /** A change since the last layout reaches the images (or adds one) */
  isDirty: boolean
}

/** Space kept between a free image and the text around it */
const MARGIN = 8
/** A side of a free image narrower than this gets no text, as in Word: the line goes on past the image */
const MIN_SIDE = 64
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
              isDirty: true,
            }),
            apply: (tr, value, _oldState, newState) => {
              const layout = tr.getMeta(freeWrapKey) as ILayout | undefined

              if (layout) {
                return layout
              }

              if (!tr.docChanged) {
                return value
              }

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
                bands: value.bands.map(band => ({
                  from: tr.mapping.map(band.from, -1),
                  to: tr.mapping.map(band.to, 1),
                })),
                isDirty: value.isDirty || reachesImages(tr, value, newState),
              }
            },
          },

          props: {
            decorations(state) {
              const layout = freeWrapKey.getState(state)

              if (!layout || (!layout.gaps.length && !layout.spacers.length)) {
                return null
              }

              return DecorationSet.create(state.doc, [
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
            },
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

                const state = freeWrapKey.getState(view.state)

                if (view.isDestroyed || view.composing || !(state?.isDirty || force)) {
                  return
                }

                force = false

                isLayingOut = true

                try {
                  layOut(view)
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

                if (freeWrapKey.getState(view.state)?.isDirty || isLiftChanged) {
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

// Whether a change can move the text next to a free image: it starts before the end of that text, or it brings a
// free image in (pasted, moved there, or an image set to free)
function reachesImages(tr: Transaction, layout: ILayout, state: EditorState) {
  const size = state.doc.content.size

  return tr.steps.some((step, index) => {
    // The range the step changes, in the document it applies to: a replace or a mark change has `from` and `to`,
    // an attribute change has `pos`
    const raw = step as unknown as { from?: number, to?: number, pos?: number }
    const start = raw.from ?? raw.pos ?? 0
    const stop = raw.to ?? start + 1
    const before = tr.mapping.slice(0, index)

    if (layout.bands.some(band => stop >= before.map(band.from, -1) && start <= before.map(band.to, 1))) {
      return true
    }

    // The same range in the final document, with what the step put there
    const after = tr.mapping.slice(index)
    const from = Math.min(after.map(start, -1), size)
    const to = Math.min(Math.max(after.map(stop, 1), from), size)
    let found = false

    state.doc.nodesBetween(from, to, node => {
      found ||= node.type.name === 'wysiwygImage' && wysiwygImageFloat(node.attrs) === 'free'

      return !found
    })

    return found
  })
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

function setLayout(view: EditorView, layout: ILayout) {
  view.dispatch(view.state.tr
    .setMeta(freeWrapKey, {
      ...layout,
      gaps: [...layout.gaps],
      spacers: [...layout.spacers],
    })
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

// The line boxes of a text block, top to bottom, without the images drawn over it
function linesOf(el: HTMLElement, skip: IRect[]) {
  const range = el.ownerDocument.createRange()
  const lines: ILine[] = []

  range.selectNodeContents(el)

  for (const rect of range.getClientRects()) {
    const isSkipped = skip.some(s => rect.left >= s.left - 1 && rect.right <= s.right + 1
      && rect.top >= s.top - 1 && rect.bottom <= s.bottom + 1)

    if (isSkipped || rect.height < 2) {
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

// The line an inline position is on, read from the text next to it (the image there is drawn elsewhere)
function lineOfPos(view: EditorView, pos: number, lines: ILine[]) {
  const $pos = view.state.doc.resolve(pos)
  const candidates: [number, -1 | 1][] = []

  if ($pos.nodeBefore) {
    candidates.push([pos, -1])
  }

  const after = $pos.nodeAfter
    ? pos + $pos.nodeAfter.nodeSize
    : pos

  if (view.state.doc.resolve(after).nodeAfter) {
    candidates.push([after, 1])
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

function layOut(view: EditorView) {
  const images = freeImagesOf(view.state)
  const layout: ILayout = {
    gaps: [],
    spacers: [],
    bands: [],
    isDirty: false,
  }

  // Start from the text without gaps: where each image sits depends on the lines above it only
  setLayout(view, layout)

  if (!images.length) {
    return
  }

  const dom = view.dom
  const box = dom.getBoundingClientRect()
  const style = getComputedStyle(dom)
  const contentLeft = box.left + Number.parseFloat(style.paddingLeft)
  const contentRight = box.right - Number.parseFloat(style.paddingRight)

  // The images, not yet placed: each is placed when the walk reaches the line it is on
  const obstacles: IObstacle[] = []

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

  // Hit tests (finding positions at a point) go through the images while they are worked around
  dom.classList.add('is-free-wrap-measuring')

  try {
    walkBlocks(view, obstacles, layout, { contentLeft, contentRight })
  } finally {
    dom.classList.remove('is-free-wrap-measuring')
  }

  // Keep where the images reach, for the next change to tell whether it needs a layout
  setLayout(view, layout)
}

function placeImage(obstacle: IObstacle, top: number) {
  const height = obstacle.bottom - obstacle.top

  obstacle.top = top
  obstacle.bottom = top + height
  obstacle.isPlaced = true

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

// Lays out the text beside the images, one stretch (band) at a time: from the block the next image is in, down to
// the first block below every image placed so far. The text between the stretches is not measured
function walkBlocks(
  view: EditorView,
  obstacles: IObstacle[],
  layout: ILayout,
  bounds: { contentLeft: number, contentRight: number },
) {
  const { doc } = view.state
  const imageRects = () => obstacles.map(o => o.el.getBoundingClientRect())

  for (;;) {
    const next = obstacles.filter(o => !o.isPlaced).sort((a, b) => a.pos - b.pos)[0]

    if (!next) {
      return
    }

    const band: IBand = { from: next.pos, to: next.pos }
    let isFirst = true

    layout.bands.push(band)

    for (const { node, pos } of blocksFrom(doc, next.pos)) {
      const blockEnd = pos + node.nodeSize
      const hasPending = obstacles.some(o => !o.isPlaced && o.pos > pos && o.pos < blockEnd)
      const el = view.nodeDOM(pos)

      if (!(el instanceof HTMLElement)) {
        continue
      }

      const placed = obstacles.filter(o => o.isPlaced)
      const rect = el.getBoundingClientRect()

      // Below every image placed so far, with no image of its own: the text from here does not reach them
      if (!isFirst && !hasPending && rect.top > Math.max(...placed.map(o => o.bottom)) + MARGIN) {
        break
      }

      if (isFirst) {
        band.from = pos
        isFirst = false
      }

      band.to = blockEnd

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
        imageRects,
      })
    }

    // Its line was not found (it should not happen): it stays where it is, and the walk goes on to the next one
    if (!next.isPlaced) {
      placeImage(next, next.el.getBoundingClientRect().top)
    }
  }
}

function layOutTextBlock(view: EditorView, options: {
  el: HTMLElement
  node: PMNode
  pos: number
  obstacles: IObstacle[]
  layout: ILayout
  bounds: { contentLeft: number, contentRight: number }
  imageRects: () => DOMRect[]
}) {
  const { el, node, pos, obstacles, layout, bounds, imageRects } = options
  const blockStart = pos + 1
  const blockEnd = pos + 1 + node.content.size
  // One character per position, inline nodes as one placeholder
  const text = node.textBetween(0, node.content.size, '￼', '￼')
  const anchored = obstacles.filter(o => !o.isPlaced && o.pos >= blockStart && o.pos < blockEnd)
  let settled = -Infinity

  for (let guard = 0; guard < 500; guard++) {
    const lines = linesOf(el, imageRects())
    // By its middle: a taller chip on a line reaches up into the line above
    const line = lines.find(l => (l.top + l.bottom) / 2 > settled)

    if (!line) {
      return
    }

    // The images whose position is in this block are placed at the top of the line it is on
    for (const obstacle of anchored.filter(o => !o.isPlaced)) {
      if (lineOfPos(view, obstacle.pos, lines) === line) {
        placeImage(obstacle, line.top)
      }
    }

    settled = line.bottom

    const crossing = obstacles
      .filter(o => o.isPlaced && o.top < line.bottom && o.bottom > line.top)
      .sort((a, b) => a.left - b.left)

    for (const obstacle of crossing) {
      // Read the line again: a gap before this one moved the text on it
      const now = linesOf(el, imageRects()).find(l => (l.top + l.bottom) / 2 > line.top && (l.top + l.bottom) / 2 < line.bottom) ?? line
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
      // to this line: that gap's line takes the rest of the image's height, and it goes on below the image
      const last = layout.gaps.at(-1)

      if (last?.pos === gap.pos && !isNil(last.top)) {
        last.width = Math.floor(bounds.contentRight - Math.max(textLeftOf(el), bounds.contentLeft)) - 1
        last.height = Math.ceil(obstacle.bottom + MARGIN - last.top)
        settled = last.top + last.height
        setLayout(view, layout)

        break
      }

      layout.gaps.push({ ...gap, top: now.top })
      setLayout(view, layout)
    }
  }
}

function gapFor(view: EditorView, options: {
  line: ILine
  obstacle: IObstacle
  el: HTMLElement
  blockStart: number
  blockEnd: number
  text: string
  bounds: { contentLeft: number, contentRight: number }
}) {
  const { line, obstacle, el, blockStart, blockEnd, text, bounds } = options
  const imageLeft = obstacle.left - MARGIN
  const imageRight = obstacle.right + MARGIN
  const mid = (line.top + line.bottom) / 2
  const textLeft = Math.max(textLeftOf(el), bounds.contentLeft)

  // The text on this line stops before the image
  if (line.right <= imageLeft && line.left < imageLeft) {
    return
  }

  // The line is already past the image (a gap on it does that)
  if (line.left >= imageRight) {
    return
  }

  const lineStart = view.posAtCoords({ left: line.left + 1, top: mid })?.pos ?? blockStart
  let pos: number
  let left: number

  if (imageLeft - textLeft < MIN_SIDE) {
    // Too little room on the left: that side stays free
    pos = lineStart
    left = line.left
  } else {
    const atImage = view.posAtCoords({ left: imageLeft - 1, top: mid })?.pos ?? blockEnd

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
