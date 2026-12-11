/**
 * The transaction meta that tells the `freeWrap` extension where the free image being dragged is (an
 * `IFreeWrapDrag`, or null once the drag ends), so the text makes room for it while it moves
 */
export const WYSIWYG_FREE_WRAP_DRAG_META = 'wysiwygFreeWrapDrag'

/** Up to this height (in px) an image that is not floated stays in the line of text, like an icon */
export const WYSIWYG_INLINE_IMAGE_MAX_HEIGHT = 40

/** Whether an image of this height stays in the line of text; a taller one (or one of unknown size) gets its own line */
export function isInlineSizeImage(height: unknown) {
  const value = Number.parseFloat(String(height ?? ''))

  return Number.isFinite(value) && value <= WYSIWYG_INLINE_IMAGE_MAX_HEIGHT
}

export type IWysiwygImageFloat = 'left' | 'right' | 'none' | 'free'

/**
 * Where an image sits:
 * - `left` / `right`: at that side from the line it is on, the text wrapping on the other side
 * - `free`: anywhere over the text, which runs on both sides of it (see the `freeWrap` extension); `freeX` says
 *   where across the text it sits
 * - `none`: in the line of text, like a word; only a small image (an icon) sits there, a bigger one is `free`
 *
 * An image with no setting sits in the line when it is small and wraps on the left when it is bigger
 */
export function wysiwygImageFloat(attrs: { float?: unknown, height?: unknown }): IWysiwygImageFloat {
  if (attrs.float === 'left' || attrs.float === 'right') {
    return attrs.float
  }

  const isSmall = isInlineSizeImage(attrs.height)

  if (attrs.float === 'free' || attrs.float === 'none') {
    return isSmall
      ? 'none'
      : 'free'
  }

  return isSmall
    ? 'none'
    : 'left'
}

/** Where across the text a free image sits: 0 at the left edge, 1 at the right edge */
export function wysiwygImageFreeX(value: unknown) {
  const x = Number.parseFloat(String(value ?? ''))

  return Number.isFinite(x)
    ? Math.min(1, Math.max(0, x))
    : 0.5
}

/**
 * Before the editor lays the text out around a free image (on the server, before it mounts, or in anything else
 * that reads the content), it wraps on the side it is closer to
 */
export function wysiwygImageFallbackFloat(attrs: { float?: unknown, height?: unknown, freeX?: unknown }) {
  const float = wysiwygImageFloat(attrs)

  if (float !== 'free') {
    return float
  }

  return wysiwygImageFreeX(attrs.freeX) < 0.5
    ? 'left'
    : 'right'
}
