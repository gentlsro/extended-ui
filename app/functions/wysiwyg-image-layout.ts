/** Up to this height (in px) an image that is not floated stays in the line of text, like an icon */
export const WYSIWYG_INLINE_IMAGE_MAX_HEIGHT = 40

/** Whether an image of this height stays in the line of text; a taller one (or one of unknown size) gets its own line */
export function isInlineSizeImage(height: unknown) {
  const value = Number.parseFloat(String(height ?? ''))

  return Number.isFinite(value) && value <= WYSIWYG_INLINE_IMAGE_MAX_HEIGHT
}
