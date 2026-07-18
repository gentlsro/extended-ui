// @unocss-include

export const WYSIWYG_DEFAULT_PROPS = {
  ui: {
    containerClass() {
      const base = 'flex flex-col relative'

      return {
        base,
        all: `${base}`,
      } as const
    },
    contentClass() {
      const base = 'relative cursor-text'
      const contentEditor = '[&_.tiptap]:(grow p-2 rounded-custom rounded-custom border-1 border-ca)'

      return {
        base,
        contentEditor,
        all: `${base} ${contentEditor}`,
      } as const
    },
    commandBtnClass() {
      const base = ''

      return {
        base,
        all: `${base}`,
      } as const
    },
    mentionClass() {
      const base = 'bg-primary/5 dark:bg-primary/35 border-1 border-primary color-primary dark:color-white'

      return {
        base,
        all: `${base}`,
      } as const
    },
  },
}
