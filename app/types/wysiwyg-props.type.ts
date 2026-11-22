import type { AllowedComponentProps, CSSProperties } from 'vue'
import type { Extension } from '@tiptap/vue-3'
import type { FocusPosition } from '@tiptap/core'
import type { ImageOptions } from '@tiptap/extension-image'
import type { PlaceholderOptions } from '@tiptap/extension-placeholder'

// Types
import type { IBtnProps } from '$uiProps'
import type { IWysiwygSinkProps } from './wysiwyg-sink-props.type'
import type { IWysiwygMention } from './wysiwyg-mention.type'

// Store
import type { useWysiwygStore } from '../stores/wysiwyg.store'

// Constants
import type { WYSIWYG_DEFAULT_PROPS } from '../constants/wysiwyg-default-props.constant'

export type IWysiwygProps = {
  /**
   * The model value of the editor
   */
  modelValue?: any

  /**
   * The props that should be passed to the command buttons
   */
  commandBtnProps?: Partial<IBtnProps> & AllowedComponentProps

  /**
   * The content type of the editor
   *
   * `text` stores plain text: newlines for line breaks and mentions in their `text` form
   */
  contentType?: 'markdown' | 'json' | 'html' | 'text'

  /**
   * The editing features
   *
   * - `full` - rich text with blocks, lists, marks, ...
   * - `inline` - one paragraph of plain text with line breaks and mentions
   * - `inlineRich` - `inline` with bold, italic, underline, strike, colour, font size, font family and letter spacing;
   *   with the `text` content type the value is text with inline HTML formatting (see `wysiwyg-inline-rich-text.ts`)
   *
   * @default 'full'
   */
  preset?: 'full' | 'inline' | 'inlineRich'

  /**
   * Update the model on blur instead of on every change
   */
  emitOnBlur?: boolean

  /**
   * Prevent line breaks (inline presets only)
   */
  singleLine?: boolean

  /**
   * Align keyboard shortcuts with chat/ADE composers:
   * - `Enter` submits (unless the mention picker is open)
   * - `Shift+Enter` inserts a new block / list item (standard Enter behavior)
   * - `Ctrl/Cmd+Enter` inserts a soft line break (`<br>`)
   */
  submitOnEnter?: boolean

  /**
   * Focus the editor when it is created
   */
  autofocus?: FocusPosition

  /**
   * Additional extensions to be added to the editor
   */
  extensions?: Extension[]

  /**
   * The value to be used when the editor is empty
   */
  emptyValue?: any

  /**
   * Files
   */
  files?: Array<File | IFile | FileModel> | null

  /**
   * Whether to allow files to be uploaded/dropped in the editor
   */
  allowFiles?: boolean

  /**
   * Either simple boolean to enable/disable the image extension,
   * or an object with the options for the image extension
   */
  image?: boolean | Partial<ImageOptions>

  /**
   * The mentions to use in the editor
   */
  mentions?: IWysiwygMention[]

  /**
   * Mentions configuration
   */
  mentionsConfig?: {
    /**
     * When true, the mentions will be resolved automatically
     *
     * So there will be no {{mention}} in the editor, it will just show the actual value
     * Fallbacks to the `{{mention}}` though!
     */
    resolve?: boolean

    /**
     * When true, the mention will be resolved and replaced with the actual value
     *
     * Same as `resolve` but will actually override/replace the mention completely.
     * Again, fallbacks to the `{{mention}}`!
     */
    replace?: boolean

    /**
     * When mentions get replaced, this function will be called
     */
    onReplace?: (html: string) => void
  }

  /**
   * Modifiers
   */
  modifiers?: {
    /**
     * When true, the files will inlined in the editor rather than using the `FilePreview` component
     */
    preferInlineImage?: boolean

    /**
     * Upload files immediately after they are dropped
     */
    uploadFilesImmediately?: boolean

    /**
     * When an image is inserted, this function will be called
     *
     * If used, you must handle the image insertion yourself!
     */
    onImageInsert?: (payload: {
      img: FileModel | IFile
      pos?: number
      getStore: () => ReturnType<typeof useWysiwygStore>
    }) => void

    /**
     * When a file is removed, this function will be called
     */
    onFileRemoved?: (payload: {
      file: FileModel | IFile
      getStore: () => ReturnType<typeof useWysiwygStore>

      /**
       * Whether the file is still referenced in the editor
       * = we can have multiple files with the same path in the editor, so this
       * flag lets us know if, after the file is removed, there are still other references to it
       */
      isStillReferenced: boolean
    }) => void
  }

  /**
   * Either simple string to set the placeholder,
   * or an object with the options for the placeholder extension
   */
  placeholder?: string
    | (Partial<PlaceholderOptions> & { mode?: 'firstLine' | 'everyLine' | undefined })

  /**
   * Whether the editor is readonly
   */
  readonly?: boolean

  /**
   * The props that should be passed to the sink
   */
  sinkProps?: Partial<IWysiwygSinkProps>

  /**
   * Visual configuration
   */
  ui?: {
    /**
     * Class to apply to the container
     */
    containerClass?: (payload: {
      defaults: ReturnType<typeof WYSIWYG_DEFAULT_PROPS['ui']['containerClass']>
    }) => ClassType

    /**
     * Style to apply to the container
     */
    containerStyle?: () => CSSProperties

    /**
     * Class to apply to the content
     */
    contentClass?: (payload: {
      defaults: ReturnType<typeof WYSIWYG_DEFAULT_PROPS['ui']['contentClass']>
    }) => ClassType

    /**
     * Style to apply to the content
     */
    contentStyle?: () => CSSProperties

    /**
     * Class to apply to the command buttons
     */
    commandBtnClass?: (payload: {
      defaults: ReturnType<typeof WYSIWYG_DEFAULT_PROPS['ui']['commandBtnClass']>
    }) => ClassType

    /**
     * Style to apply to the command buttons
     */
    commandBtnStyle?: () => CSSProperties

    /**
     * Class to apply to the mentions
     */
    mentionClass?: (payload: {
      defaults: ReturnType<typeof WYSIWYG_DEFAULT_PROPS['ui']['mentionClass']>
    }) => ClassType

    /**
     * Style to apply to the mentions
     */
    mentionStyle?: () => CSSProperties
  }
}
