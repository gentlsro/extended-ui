export type IWysiwygImageDrawingTool = 'pen' | 'arrow' | 'rectangle' | 'text'

/** The image preview's tools: the hand pans and zooms, the others draw */
export type IImageZoomPreviewTool = 'move' | IWysiwygImageDrawingTool

export type IWysiwygImageDrawingPoint = { x: number, y: number }

/** One stroke of a drawing, in the image's own pixels */
export type IWysiwygImageDrawingShape = {
  tool: IWysiwygImageDrawingTool
  color: string
  width: number
  points: IWysiwygImageDrawingPoint[]
  /** A text shape's text, its top left corner at the first point */
  text?: string
}

/** The colours offered for drawing: readable on light and dark screenshots alike */
export const WYSIWYG_IMAGE_DRAWING_COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#111827'] as const

/** A stroke width that reads the same on a small and on a large image */
export function getWysiwygImageDrawingWidth(image: { width: number, height: number }) {
  return Math.max(2, Math.round(Math.max(image.width, image.height) / 250))
}

/** A text shape's font size, from its stroke width */
export function getWysiwygImageDrawingFontSize(width: number) {
  return width * 9
}

/** The font text is written in, on the canvas and while typing it */
export const WYSIWYG_IMAGE_DRAWING_FONT = '600 {size}px system-ui, sans-serif'

function drawPen(ctx: CanvasRenderingContext2D, points: IWysiwygImageDrawingPoint[]) {
  const [first] = points

  if (!first) {
    return
  }

  ctx.beginPath()
  ctx.moveTo(first.x, first.y)

  // A single press is a dot
  if (points.length === 1) {
    ctx.lineTo(first.x + 0.01, first.y)
  }

  // Through the midpoints between samples, so a fast stroke is a curve, not a polyline
  for (let idx = 1; idx < points.length - 1; idx++) {
    const point = points[idx]!
    const next = points[idx + 1]!

    ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2)
  }

  const last = points.at(-1)!

  if (points.length > 1) {
    ctx.lineTo(last.x, last.y)
  }

  ctx.stroke()
}

function drawArrow(ctx: CanvasRenderingContext2D, from: IWysiwygImageDrawingPoint, to: IWysiwygImageDrawingPoint, width: number) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const head = width * 4

  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(to.x, to.y)
  ctx.moveTo(to.x - head * Math.cos(angle - Math.PI / 6), to.y - head * Math.sin(angle - Math.PI / 6))
  ctx.lineTo(to.x, to.y)
  ctx.lineTo(to.x - head * Math.cos(angle + Math.PI / 6), to.y - head * Math.sin(angle + Math.PI / 6))
  ctx.stroke()
}

/** Paints one shape onto the canvas */
export function drawWysiwygImageShape(ctx: CanvasRenderingContext2D, shape: IWysiwygImageDrawingShape) {
  const from = shape.points[0]
  const to = shape.points.at(-1)

  if (!from || !to) {
    return
  }

  ctx.save()
  ctx.strokeStyle = shape.color
  ctx.lineWidth = shape.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  if (shape.tool === 'text') {
    const size = getWysiwygImageDrawingFontSize(shape.width)

    ctx.fillStyle = shape.color
    ctx.font = WYSIWYG_IMAGE_DRAWING_FONT.replace('{size}', String(size))
    // Centred in a line as high as the font, as the field it was typed in has it
    ctx.textBaseline = 'middle'
    ctx.fillText(shape.text ?? '', from.x, from.y + size / 2)
  } else if (shape.tool === 'pen') {
    drawPen(ctx, shape.points)
  } else if (shape.tool === 'arrow') {
    drawArrow(ctx, from, to, shape.width)
  } else {
    ctx.strokeRect(Math.min(from.x, to.x), Math.min(from.y, to.y), Math.abs(to.x - from.x), Math.abs(to.y - from.y))
  }

  ctx.restore()
}

/** Every shape, on top of the image when given (the saved image) or on their own (over the shown image) */
export function renderWysiwygImageDrawing(payload: {
  ctx: CanvasRenderingContext2D
  image?: HTMLImageElement
  shapes: IWysiwygImageDrawingShape[]
}) {
  const { ctx, image, shapes } = payload

  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)

  if (image) {
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
  }

  shapes.forEach(shape => drawWysiwygImageShape(ctx, shape))
}

/** Loads an image for drawing; a remote one asks for CORS, so the canvas can still be exported */
export function loadWysiwygImageForDrawing(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()

    if (/^https?:/.test(src) && new URL(src).origin !== window.location.origin) {
      image.crossOrigin = 'anonymous'
    }

    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The image could not be loaded'))
    image.src = src
  })
}
