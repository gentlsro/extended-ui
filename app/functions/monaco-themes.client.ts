import oneDarkPro from '@shikijs/themes/one-dark-pro'
import oneLight from '@shikijs/themes/one-light'
import type * as Monaco from 'monaco-editor'
import { MONACO_DARK_THEME, MONACO_LIGHT_THEME } from '../constants/monaco-theme-names.constant'

export { MONACO_DARK_THEME, MONACO_LIGHT_THEME } from '../constants/monaco-theme-names.constant'

export function registerMonacoThemes(monaco: typeof Monaco) {
  monaco.editor.defineTheme(MONACO_LIGHT_THEME, {
    base: 'vs',
    inherit: true,
    colors: oneLight.colors as Monaco.editor.IColors,
    rules: createOneThemeRules({
      comment: 'A0A1A7',
      foreground: '383A42',
      function: '4078F2',
      keyword: 'A626A4',
      number: '986801',
      operator: '0184BC',
      property: 'E45649',
      string: '50A14F',
      type: 'C18401',
    }),
  })
  monaco.editor.defineTheme(MONACO_DARK_THEME, {
    base: 'vs-dark',
    inherit: true,
    colors: oneDarkPro.colors as Monaco.editor.IColors,
    rules: createOneThemeRules({
      comment: '5C6370',
      foreground: 'ABB2BF',
      function: '61AFEF',
      keyword: 'C678DD',
      number: 'D19A66',
      operator: '56B6C2',
      property: 'E06C75',
      string: '98C379',
      type: 'E5C07B',
    }),
  })
}

function createOneThemeRules(colors: {
  comment: string
  foreground: string
  function: string
  keyword: string
  number: string
  operator: string
  property: string
  string: string
  type: string
}): Monaco.editor.ITokenThemeRule[] {
  return [
    { token: '', foreground: colors.foreground },
    { token: 'comment', foreground: colors.comment, fontStyle: 'italic' },
    { token: 'keyword', foreground: colors.keyword },
    { token: 'keyword.control', foreground: colors.keyword },
    { token: 'operator', foreground: colors.operator },
    { token: 'number', foreground: colors.number },
    { token: 'number.hex', foreground: colors.number },
    { token: 'string', foreground: colors.string },
    { token: 'string.escape', foreground: colors.number },
    { token: 'regexp', foreground: colors.operator },
    { token: 'type', foreground: colors.type },
    { token: 'type.identifier', foreground: colors.type },
    { token: 'identifier', foreground: colors.property },
    { token: 'variable', foreground: colors.property },
    { token: 'variable.predefined', foreground: colors.type },
    { token: 'function', foreground: colors.function },
    { token: 'function.declaration', foreground: colors.function },
    { token: 'delimiter', foreground: colors.foreground },
    { token: 'delimiter.bracket', foreground: colors.foreground },
  ]
}
