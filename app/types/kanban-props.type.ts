import type { SortableOptions } from 'sortablejs'

import type { IKanbanSelection } from './kanban-selection.type'
import type { IKanbanContainerProps } from './kanban-container-props.type'

export type IKanbanProps = {
  /**
   * The property of the items that holds unique ID
   *
   * @default 'id'
   */
  itemKey?: string

  /**
   * The property of the columns that holds unique ID
   *
   * @default 'id'
   */
  columnKey?: string

  /**
   * The property of the items that holds the position
   */
  positionKey?: string

  /**
   * The gap between positions when appending. If no integer fits between
   * adjacent cards the destination column is renumbered with this gap.
   *
   * @default 1000
   */
  positionGap?: number

  /**
   * Can be either property that connects the item to the column
   *
   * Example
   * We have an item { id: 1, name: "Some text", columnId: 2 }
   * And column      { id: 2, name: "Some column" }
   *
   * Then `mapKeyOrFnc` should be `columnId`
   *
   *
   * Or it can be a function that returns the actual `columnId` (the key can be configured via `columnKey`)
   * For example, { getter: item => item.columnId, setter: (item, column, position) => ({ ...item, columnId: column.id, position }) }
   *
   * @default 'columnId'
   */
  mapKeyOrFnc?: string
    | {
      /**
       * A function that returns the actual `columnId`
       */
      getter: (item: IItem, columns: IItem[]) => string | number | null | undefined

      /**
       * A function that sets the actual `columnId`
       *
       * The function must return the updated item. When ranks are exhausted,
       * it is called for each card in the destination column.
       */
      setter: (item: IItem, column: IItem, newPosition: number) => IItem
    }

  /**
   * Columns for the Kanban
   */
  columns: IItem[]

  /**
   * The items to show in the Kanban
   */
  items: IItem[]

  /**
   * Props that are used for the Kanban container
   */
  containerProps?: Pick<IKanbanContainerProps, 'ui'>

  /**
   * Configuration for the kanban column content
   */
  columnConfiguration?: Pick<IKanbanContainerProps, 'sortableOptions' | 'ui' | 'animationMaxItems'>

  /**
   * Selected items on the Kanban
   */
  selection?: IKanbanSelection[]

  /**
   * The column ids that should be disabled for interactions
   */
  disabledColumnIds?: Array<string | number>

  /**
   * Columns configuration
   */
  columnsConfig?: {
    /**
     * The property that holds the label for the item
     */
    labelKey?: string

    /**
     * A function to resolve the column label
     */
    getLabel?: (column: IItem) => string

    /**
     * The property that holds the column's accent colour (any CSS colour), drawn under the header
     */
    colorKey?: string

    /**
     * A function to resolve the column's accent colour
     */
    getColor?: (column: IItem) => string | undefined

    /**
     * When true, the columns will be reorderable (will show the drag handle for columns)
     */
    reorderable?: boolean | ((column: IItem) => boolean)

    /**
     * The sortable options applied to the columns
     *
     * The `onEnd` hook can be used to revert the last move. To revert the last move,
     * the `onEnd` hook should return `false`. It can be a Promise.
     */
    sortableOptions?: SortableOptions
  }

  /**
   * Selection configuration
   */
  selectionConfig?: {
    /**
     * Whether the selection is enabled
     */
    enabled?: boolean

    /**
     * Function that gets called on row select, return `false` to prevent the
     * selection from happening
     */
    onSelect?: (payload: {
      item: any
      selection: MaybeRefOrGetter<ISelection>

      /**
       * When true, only given row will should selected, others should be deselected
       */
      isSet?: boolean
    }) => void | false | Promise<void | false>
  }
}
