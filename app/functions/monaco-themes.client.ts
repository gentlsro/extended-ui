import oneDarkPro from '@shikijs/themes/one-dark-pro'
import oneLight from '@shikijs/themes/one-light'
import type * as Monaco from 'monaco-editor'
import { MONACO_DARK_THEME, MONACO_LIGHT_THEME } from '../constants/monaco-theme-names.constant'

export { MONACO_DARK_THEME, MONACO_LIGHT_THEME } from '../constants/monaco-theme-names.constant'

type IThemeTokens = {
  comment: string
  foreground: string
  function: string
  key: string
  keyword: string
  number: string
  punctuation: string
  string: string
  type: string
}

type IThemeSurface = {
  background: string
  lineNumber: string
  lineNumberActive: string
  lineHighlight: string
  guide: string
  guideActive: string
  scrollbar: string
  scrollbarHover: string
}

/**
 * Editor themes that blend into the surface the editor sits on (`bg-white` /
 * `dark:bg-dark-950`), so the editor reads as part of the panel rather than a
 * separate slab. Widget colours (suggestions, hovers) come from the One themes.
 */
export function registerMonacoThemes(monaco: typeof Monaco) {
  monaco.editor.defineTheme(MONACO_LIGHT_THEME, {
    base: 'vs',
    inherit: true,
    colors: {
      ...oneLight.colors as Monaco.editor.IColors,
      ...createSurfaceColors({
        background: '#ffffff',
        lineNumber: '#c4c4cc',
        lineNumberActive: '#52525b',
        lineHighlight: '#f4f4f6',
        guide: '#ececf0',
        guideActive: '#d4d4dc',
        scrollbar: '#0000001a',
        scrollbarHover: '#00000033',
      }),
    },
    rules: createThemeRules({
      comment: '9CA3AF',
      foreground: '27272A',
      function: '2563EB',
      key: '4F46E5',
      keyword: '9333EA',
      number: 'B45309',
      punctuation: '8A8A93',
      string: '15803D',
      type: '0E7490',
    }),
  })
  monaco.editor.defineTheme(MONACO_DARK_THEME, {
    base: 'vs-dark',
    inherit: true,
    colors: {
      ...oneDarkPro.colors as Monaco.editor.IColors,
      ...createSurfaceColors({
        background: '#080808',
        lineNumber: '#3f3f48',
        lineNumberActive: '#9a9aa3',
        lineHighlight: '#111116',
        guide: '#1a1a20',
        guideActive: '#2e2e36',
        scrollbar: '#ffffff14',
        scrollbarHover: '#ffffff26',
      }),
    },
    rules: createThemeRules({
      comment: '5C5C66',
      foreground: 'D7D9E0',
      function: '8FC7FF',
      key: 'C4CBFF',
      keyword: 'D6A6FF',
      number: 'F2B880',
      punctuation: '6B6B75',
      string: '9FD8AE',
      type: '8FD3E8',
    }),
  })
}

function createSurfaceColors(surface: IThemeSurface): Monaco.editor.IColors {
  return {
    'editor.background': surface.background,
    'editorGutter.background': surface.background,
    'editorStickyScroll.background': surface.background,
    'editorStickyScrollHover.background': surface.lineHighlight,
    'editorLineNumber.foreground': surface.lineNumber,
    'editorLineNumber.activeForeground': surface.lineNumberActive,
    'editor.lineHighlightBackground': surface.lineHighlight,
    'editor.lineHighlightBorder': '#00000000',
    'editorIndentGuide.background1': surface.guide,
    'editorIndentGuide.activeBackground1': surface.guideActive,
    'editorBracketPairGuide.background1': surface.guide,
    'editorBracketPairGuide.background2': surface.guide,
    'editorBracketPairGuide.background3': surface.guide,
    'editorBracketPairGuide.activeBackground1': surface.guideActive,
    'editorBracketPairGuide.activeBackground2': surface.guideActive,
    'editorBracketPairGuide.activeBackground3': surface.guideActive,
    'scrollbar.shadow': '#00000000',
    'scrollbarSlider.background': surface.scrollbar,
    'scrollbarSlider.hoverBackground': surface.scrollbarHover,
    'scrollbarSlider.activeBackground': surface.scrollbarHover,
    'editorOverviewRuler.border': '#00000000',
  }
}

function createThemeRules(colors: IThemeTokens): Monaco.editor.ITokenThemeRule[] {
  return [
    { token: '', foreground: colors.foreground },
    { token: 'comment', foreground: colors.comment, fontStyle: 'italic' },
    { token: 'keyword', foreground: colors.keyword },
    { token: 'keyword.control', foreground: colors.keyword },
    { token: 'operator', foreground: colors.punctuation },
    { token: 'number', foreground: colors.number },
    { token: 'number.hex', foreground: colors.number },
    { token: 'string', foreground: colors.string },
    { token: 'string.escape', foreground: colors.number },
    { token: 'regexp', foreground: colors.type },
    { token: 'type', foreground: colors.type },
    { token: 'type.identifier', foreground: colors.type },
    { token: 'identifier', foreground: colors.foreground },
    { token: 'variable', foreground: colors.foreground },
    { token: 'variable.predefined', foreground: colors.type },
    { token: 'function', foreground: colors.function },
    { token: 'function.declaration', foreground: colors.function },
    { token: 'delimiter', foreground: colors.punctuation },
    { token: 'delimiter.bracket', foreground: colors.punctuation },

    // JSON: keys and values are both strings to the tokenizer
    { token: 'string.key.json', foreground: colors.key },
    { token: 'string.value.json', foreground: colors.string },
    { token: 'number.json', foreground: colors.number },
    { token: 'keyword.json', foreground: colors.number },

    // YAML
    { token: 'type.yaml', foreground: colors.key },
    { token: 'string.yaml', foreground: colors.string },
    { token: 'number.yaml', foreground: colors.number },
    { token: 'keyword.yaml', foreground: colors.number },
  ]
}
