import type { IListItem, IListProps } from '$uiProps'

export type IWysiwygMention = {
  /**
   * The character that triggers the mention
   *
   * Note: Does not need to be a single character
   */
  char: string

  /**
   * The character that should be appended to the mention
   *
   * Note: Does not need to be a single character
   */
  appendChar?: string

  /**
   * The props that should be passed to the `List` component
   */
  listProps?: Partial<IListProps>

  /**
   * The function to use for fetching the data; not used with `sections`
   *
   */
  loadData?: NonNullable<IListProps['loadData']>

  /**
   * Sections of a grouped picker: one trigger for several kinds of mentions (e.g. users, tasks, tags)
   *
   * The picker shows a rail of the sections, a few rows of each, and searches all of them at once; a section's
   * mentions keep its own `type`, `render` and `resolveFnc`.
   */
  sections?: IWysiwygMentionSection[]

  /**
   * The type of the mention for semantic purposes
   */
  type: string

  /**
   * A function that is used to resolve the value of the mention
   */
  resolveFnc?: (payload: {
    id: string | number
    label: string
    resolvedLabel: string
    mention: IWysiwygMention
    type: string
  }) => string

  /**
   * Plain-text form of the mention
   *
   * When set, the mention is stored as text (e.g. `{{ user.value.name }}`) instead of a `<span>`,
   * and text matching `pattern` becomes a mention when it is loaded, typed or pasted.
   * Parsed mentions keep their original text, so an unedited value is saved unchanged.
   */
  text?: {
    /**
     * Matches the stored form of the mention
     */
    pattern: RegExp

    /**
     * Maps a match to the mention; return `undefined` to keep the match as plain text
     */
    parse: (match: RegExpExecArray) => { id: string | number, label?: string } | undefined

    /**
     * The stored form of a mention inserted from the picker
     */
    serialize: (payload: { id: string | number, label: string }) => string
  }

  /**
   * The components to use for rendering the item in the list
   */
  render?: {
    /**
     * The component to use for rendering the item in the list
     */
    listItemComponent?: any | ((payload: {
      item: IListItem<any>
    }) => any)

    /**
     * The component to use for rendering the mention inside the Wysiwyg editor
     */
    wysiwygComponent?: any | ((payload: {
      id: string | number
      label: string
      mention: IWysiwygMention
      resolvedLabel: string
      type: string
    }) => any)
  }
}

/** A row of a mention section */
export type IWysiwygMentionSectionItem = {
  id: string | number
  label: string

  /** Second line, e.g. where the item lives */
  description?: string

  /** Icon class shown before the label */
  icon?: string

  /** Anything the section's own row component needs */
  [key: string]: unknown
}

export type IWysiwygMentionSection = Pick<IWysiwygMention, 'type' | 'render' | 'resolveFnc'> & {
  /** Title of the section and of its rail button */
  label: string

  /** Icon class of the rail button */
  icon: string

  /** Last row of the overview when the section has more rows than it shows; defaults to the label */
  moreLabel?: string

  /**
   * The rows matching the search; `limit` is how many the picker can show (one more tells it there are more)
   */
  loadData: (payload: { search: string, limit: number }) => Promise<IWysiwygMentionSectionItem[]>
}
