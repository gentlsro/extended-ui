import type { IMonacoAbbreviation } from './monaco-abbreviation.type'
import type { IMonacoDeclaration } from './monaco-declaration.type'
import type { IMonacoMention } from './monaco-mention.type'

import type { FILE_NAME_BY_LANGUAGE } from '../constants/file-name-by-language.constant'

export type IMonacoEditorProps = {
  /**
   * Whether the editor is readonly
   */
  readonly?: boolean

  /**
   * The model value of the editor
   */
  modelValue?: string

  /**
   * The language of the editor
   */
  language?: keyof typeof FILE_NAME_BY_LANGUAGE

  /**
   * The declarations of the editor
   */
  declarations?: IMonacoDeclaration[]

  /**
   * When true, `v-model` is synced on blur instead of on every content change
   */
  emitOnBlur?: boolean

  /**
   * Custom snippet abbreviations shown in the completion widget
   */
  abbreviations?: IMonacoAbbreviation[]

  /**
   * Completions opened by a character (for example `@`) that replace it with the serialized option
   */
  mentions?: IMonacoMention[]

  /**
   * Transform Tailwind/Uno color tokens in string literals to HEX when leaving a changed line
   */
  transformTw?: boolean

  /** JSON Schema used for YAML completions, hover and validation. */
  yamlSchema?: Record<string, unknown>

  /** Stable URI used to attach this editor to a reusable virtual model. */
  modelUri?: string
}
