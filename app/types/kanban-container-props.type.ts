import type { CSSProperties } from 'vue'
import type { SortableEvent, SortableOptions } from 'sortablejs'

export type IKanbanContainerProps = {
  /**
   * The direction in which the items should be draggable
   */
  direction: 'horizontal' | 'vertical'

  /**
   * Sortable animation is turned off while the container holds more items than this. Each animation measures
   * every item of the container, which freezes long lists
   */
  animationMaxItems?: number

  /**
   * Whether the container is disabled for interactions
   */
  disabled?: boolean

  /**
   * A function that returns whether the item is selected
   */
  itemSelected?: (item: IItem) => boolean

  /**
   * Items for the DnD
   */
  items: any[]

  /**
   * Key of the property that holds the unique identifier of the item
   */
  itemKey?: string

  /**
   * Selector for the element that should be scrolled
   */
  scrollSelector?: string

  /**
   * Options to be passed to the `Sortable` instance
   */
  sortableOptions?: Omit<SortableOptions, 'onEnd'> & {
    onEnd?: (ev: SortableEvent) => any | Promise<any>

    /**
     * Called instead of `onEnd` when the drag is called off: with Escape, or by a release outside the board.
     * The item is already back in its place
     */
    onCancel?: (ev: SortableEvent) => void
  }

  /**
   * Visual configuration
   */
  ui?: {
    /**
     * Class to be applied to the content container (~ the items container)
     */
    contentClass?: ClassType

    /**
     * Style to be applied to the content container (~ the items container)
     */
    contentStyle?: CSSProperties

    /**
     * Class to be applied to the container
     */
    containerClass?: ClassType

    /**
     * Style to be applied to the container
     */
    containerStyle?: CSSProperties

    /**
     * Class to be applied to the header
     */
    headerClass?: ClassType

    /**
     * Style to be applied to the header
     */
    headerStyle?: CSSProperties

    /**
     * Class to be applied to the items
     */
    itemClass?: (payload: {
      item: IItem
      index: number
      items: IItem[]
    }) => ClassType

    /**
     * Style to be applied to the items
     */
    itemStyle?: (payload: {
      item: IItem
      index: number
      items: IItem[]
    }) => CSSProperties
  }
}
