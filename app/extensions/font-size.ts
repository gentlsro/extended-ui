import { FontSize } from '@tiptap/extension-text-style'
import type { FontSizeOptions } from '@tiptap/extension-text-style'

// Custom FontSize extension with markdown support for {fs:value}text{/fs} syntax
// Note: renderMarkdown is handled by TextStyleWithMarkdown since fontSize is an attribute on the textStyle mark
const FontSizeWithMarkdown = FontSize.extend({
  markdownTokenName: 'fontSize',

  markdownTokenizer: {
    name: 'fontSize',
    level: 'inline',
    start: (src: string) => src.indexOf('{fs:'),
    tokenize(src: string, _tokens: any, lexer: any) {
      const match = /^\{fs:([^}]+)\}([\s\S]*?)\{\/fs\}/.exec(src)
      if (!match) {
        return undefined
      }

      return {
        type: 'fontSize',
        raw: match[0],
        fontSize: match[1],
        text: match[2],
        tokens: lexer.inlineTokens(match[2]),
      }
    },
  },

  parseMarkdown: (token: any, helpers: any) => {
    const content = helpers.parseInline(token.tokens || [])

    return helpers.applyMark('textStyle', content, { fontSize: token.fontSize })
  },
})

export function fontSize(options?: FontSizeOptions) {
  return FontSizeWithMarkdown.configure(options)
}
