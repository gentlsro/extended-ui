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
   * The function to use for fetching the data
   *
   */
  loadData: NonNullable<IListProps['loadData']>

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
