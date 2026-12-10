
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
      const contentEditor = '[&_.tiptap]:grow [&_.tiptap]:p-2 [&_.tiptap]:rounded-custom [&_.tiptap]:rounded-custom [&_.tiptap]:border [&_.tiptap]:border-ca'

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
      const base = 'bg-primary/5 dark:bg-primary/35 border border-primary text-primary dark:text-white'

      return {
        base,
        all: `${base}`,
      } as const
    },
  },
}
