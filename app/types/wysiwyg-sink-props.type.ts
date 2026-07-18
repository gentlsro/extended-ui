// Constants
import type { CSSProperties } from 'vue'
import type { WYSIWYG_SINK_DEFAULT_PROPS } from '../constants/wysiwyg-sink-default-props.constant'

export type IWysiwygSinkProps = {
  /**
   * Whether the sink is enabled (= shown)
   */
  enabled?: boolean

  /**
   * When true, the sink will be visible even when the editor is not focused
   */
  alwaysVisible?: boolean

  /**
   * When true, the sink will float on top (or bottom, based on `placement`)
   * of the input (sticky positioned)
   */
  floating?: boolean

  /**
   * When using `floating`, this prop will determine the placement of the sink
   */
  placement?: 'top' | 'bottom'

  /**
   * Visual configuration
   */
  ui?: {
    /**
     * Class to apply to the container
     */
    containerClass?: (payload: {
      defaults: ReturnType<typeof WYSIWYG_SINK_DEFAULT_PROPS['ui']['containerClass']>
    }) => ClassType

    /**
     * Style to apply to the container
     */
    containerStyle?: () => CSSProperties

    /**
     * Class to apply to the content
     */
    contentClass?: (payload: {
      defaults: ReturnType<typeof WYSIWYG_SINK_DEFAULT_PROPS['ui']['contentClass']>
    }) => ClassType

    /**
     * Style to apply to the content
     */
    contentStyle?: () => CSSProperties
  }
}
