// @unocss-include
export const WYSIWYG_SINK_DEFAULT_PROPS = {
  ui: {
    containerClass(payload: { placement: 'top' | 'bottom', floating: boolean }) {
      const base = 'relative flex gap-2 items-center w-full shrink-0 overflow-auto p-1 dark:bg-dark-950/90 bg-white/90'

      // Placement top
      const placementTop = '[&.placement--top]:(order-first)'

      // Placement bottom
      const placementBottom = '[&.placement--bottom]:(order-last)'

      // Floating
      let floating = ''

      if (payload.floating && payload.placement === 'top') {
        floating = '[&.is-floating.placement--top]:(sticky z-11 left-0 top-2)'
      } else if (payload.floating && payload.placement === 'bottom') {
        floating = '[&.is-floating.placement--bottom]:(sticky z-11 left-0 bottom-0)'
      }

      return {
        base,
        floating,
        placementTop,
        placementBottom,
        all: `${base} ${placementTop} ${floating} ${placementBottom}`,
      } as const
    },

    contentClass() {
      const base = 'relative z-$zLogo rounded-custom p-x-1 p-y-2px gap-px'
      const bg = ''

      return {
        base,
        bg,
        all: `${base} ${bg}`,
      } as const
    },
  },
}
