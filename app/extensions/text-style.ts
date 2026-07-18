import { Color, LineHeight, TextStyle } from '@tiptap/extension-text-style'
import type { ColorOptions, LineHeightOptions, TextStyleOptions } from '@tiptap/extension-text-style'

// Custom TextStyle mark with markdown support for {color:hex}text{/color}, {fs:value}text{/fs}, and {lh:value}text{/lh} syntax
const TextStyleWithMarkdown = TextStyle.extend({
  // Token name must match the tokenizer's type output
  markdownTokenName: 'textColor',

  // Custom tokenizer to parse {color:hex}text{/color} syntax
  markdownTokenizer: {
    name: 'textColor',
    level: 'inline',
    start: (src: string) => src.indexOf('{color:'),
    tokenize(src: string, _tokens: any, lexer: any) {
      // Match {color:#hex}content{/color} or {color:name}content{/color}
      const match = /^\{color:([^}]+)\}([\s\S]*?)\{\/color\}/.exec(src)
      if (!match) {
        return undefined
      }

      return {
        type: 'textColor',
        raw: match[0],
        color: match[1],
        text: match[2],
        tokens: lexer.inlineTokens(match[2]),
      }
    },
  },

  // Parse markdown token to editor mark
  parseMarkdown: (token: any, helpers: any) => {
    const content = helpers.parseInline(token.tokens || [])

    return helpers.applyMark('textStyle', content, { color: token.color })
  },

  // Render editor mark to markdown - wraps content with {color:hex}...{/color}, {fs:value}...{/fs}, and {lh:value}...{/lh}
  renderMarkdown: (node: any, helpers: any) => {
    let content = helpers.renderChildren(node.content || [])
    const color = node.attrs?.color
    const lineHeight = node.attrs?.lineHeight
    const fontSize = node.attrs?.fontSize

    // Wrap with line height first (inner)
    if (lineHeight) {
      content = `{lh:${lineHeight}}${content}{/lh}`
    }

    // Wrap with font size
    if (fontSize) {
      content = `{fs:${fontSize}}${content}{/fs}`
    }

    // Wrap with color (outer)
    if (color) {
      content = `{color:${color}}${content}{/color}`
    }

    return content
  },
})

// Custom LineHeight extension with markdown support for {lh:value}text{/lh} syntax
// Note: renderMarkdown is handled by TextStyleWithMarkdown since lineHeight is an attribute on the textStyle mark
const LineHeightWithMarkdown = LineHeight.extend({
  // Token name must match the tokenizer's type output
  markdownTokenName: 'lineHeight',

  // Custom tokenizer to parse {lh:value}text{/lh} syntax
  markdownTokenizer: {
    name: 'lineHeight',
    level: 'inline',
    start: (src: string) => src.indexOf('{lh:'),
    tokenize(src: string, _tokens: any, lexer: any) {
      // Match {lh:value}content{/lh}
      const match = /^\{lh:([^}]+)\}([\s\S]*?)\{\/lh\}/.exec(src)
      if (!match) {
        return undefined
      }

      return {
        type: 'lineHeight',
        raw: match[0],
        lineHeight: match[1],
        text: match[2],
        tokens: lexer.inlineTokens(match[2]),
      }
    },
  },

  // Parse markdown token to editor mark
  parseMarkdown: (token: any, helpers: any) => {
    const content = helpers.parseInline(token.tokens || [])

    return helpers.applyMark('textStyle', content, { lineHeight: token.lineHeight })
  },
})

export function textStyle(options?: {
  textStyleOptions?: TextStyleOptions
  colorOptions?: ColorOptions
  lineHeightOptions?: LineHeightOptions
}) {
  return [
    Color.configure(options?.colorOptions),
    TextStyleWithMarkdown.configure(options?.textStyleOptions),
    LineHeightWithMarkdown.configure(options?.lineHeightOptions),
  ]
}
