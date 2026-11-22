import { Extension } from '@tiptap/core'
import { BackgroundColor, Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style'

// Constants
import { INLINE_RICH_TEXT_STYLES } from '../functions/wysiwyg-inline-rich-text'

// The styles Tiptap's own extensions hold
const TIPTAP_STYLES = new Set(['color', 'fontSize', 'fontFamily', 'backgroundColor'])

/**
 * A CSS property as an attribute of the text style mark, like Tiptap's font size (set with
 * `setMark('textStyle', { [attr]: value })`)
 */
function textStyleAttribute(attr: string, property: string) {
  return Extension.create({
    name: `textStyle-${attr}`,

    addGlobalAttributes() {
      return [{
        types: ['textStyle'],
        attributes: {
          [attr]: {
            default: null,
            parseHTML: element => element.style.getPropertyValue(property) || null,
            renderHTML: attributes => attributes[attr] ? { style: `${property}: ${attributes[attr]}` } : {},
          },
        },
      }]
    },
  })
}

/**
 * The text styles of the `inlineRich` preset on the text style mark (see `INLINE_RICH_TEXT_STYLES` for how they are
 * stored): Tiptap's colour, font size, font family and background colour, and the rest as attributes of their own
 */
export function inlineRichTextStyle() {
  return [
    TextStyle,
    Color,
    FontSize,
    FontFamily,
    BackgroundColor,
    // (the rest of `INLINE_RICH_TEXT_STYLES`)
    ...INLINE_RICH_TEXT_STYLES
      .filter(({ attr }) => !TIPTAP_STYLES.has(attr))
      .map(({ attr, property }) => textStyleAttribute(attr, property)),
  ]
}
