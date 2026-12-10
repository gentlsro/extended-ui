export const WYSIWYG_SINK_DEFAULT_PROPS = {
  ui: {
    containerClass(payload: { placement: 'top' | 'bottom', floating: boolean }) {
      const base = 'relative flex gap-2 items-center w-full shrink-0 overflow-auto p-1 dark:bg-dark-950/90 bg-white/90'

      const placementTop = '[&.placement--top]:order-first'

      const placementBottom = '[&.placement--bottom]:order-last'

      let floating = ''

      if (payload.floating && payload.placement === 'top') {
        floating = '[&.is-floating.placement--top]:sticky [&.is-floating.placement--top]:z-11 [&.is-floating.placement--top]:left-0 [&.is-floating.placement--top]:top-2'
      } else if (payload.floating && payload.placement === 'bottom') {
        floating = '[&.is-floating.placement--bottom]:sticky [&.is-floating.placement--bottom]:z-11 [&.is-floating.placement--bottom]:left-0 [&.is-floating.placement--bottom]:bottom-0'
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
      const base = 'relative z-(--zLogo) rounded-custom px-1 py-[2px] gap-px'
      const bg = ''

      return {
        base,
        bg,
        all: `${base} ${bg}`,
      } as const
    },
  },
}
