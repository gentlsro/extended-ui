/** Up to this height (in px) an image that is not floated stays in the line of text, like an icon */
export const WYSIWYG_INLINE_IMAGE_MAX_HEIGHT = 40

/** Whether an image of this height stays in the line of text; a taller one (or one of unknown size) gets its own line */
export function isInlineSizeImage(height: unknown) {
  const value = Number.parseFloat(String(height ?? ''))

  return Number.isFinite(value) && value <= WYSIWYG_INLINE_IMAGE_MAX_HEIGHT
}

/**
 * The side an image floats to, the text wrapping around it, or `none` when it sits in the line of text (set
 * explicitly with `float: 'none'`). An image with no setting sits in the line when it is small, and wraps on the
 * left when it is bigger
 */
export function wysiwygImageFloat(attrs: { float?: unknown, height?: unknown }): 'left' | 'right' | 'none' {
  if (attrs.float === 'left' || attrs.float === 'right' || attrs.float === 'none') {
    return attrs.float
  }

  return isInlineSizeImage(attrs.height)
    ? 'none'
    : 'left'
}
