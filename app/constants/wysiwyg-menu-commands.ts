// Types
import type { IWysiwygCommand } from '../types/wysiwyg-command.type'

export const WYSIWYG_MENU_COMMANDS = [
  // Headings
  {
    id: 'H1',
    label: () => $t('wysiwyg.setH1'),
    icon: 'i-lucide:heading-1',
    group: () => $t('wysiwyg.headings'),
    execute: ({ editor }) => {
      editor.chain().focus().toggleHeading({ level: 1 }).run()
    },
  },
  {
    id: 'H2',
    label: () => $t('wysiwyg.setH2'),
    icon: 'i-lucide:heading-2',
    group: () => $t('wysiwyg.headings'),
    execute: ({ editor }) => {
      editor.chain().focus().toggleHeading({ level: 2 }).run()
    },
  },
  {
    id: 'H3',
    label: () => $t('wysiwyg.setH3'),
    icon: 'i-lucide:heading-3',
    group: () => $t('wysiwyg.headings'),
    execute: ({ editor }) => {
      editor.chain().focus().toggleHeading({ level: 3 }).run()
    },
  },

  // Lists
  {
    id: 'bulletList',
    label: () => $t('wysiwyg.bulletList'),
    icon: 'i-material-symbols:format-list-bulleted-rounded',
    group: () => $t('wysiwyg.lists'),
    execute: ({ editor }) => {
      editor.chain().focus().toggleBulletList().run()
    },
  },
  {
    id: 'numberedList',
    label: () => $t('wysiwyg.numberedList'),
    icon: 'i-material-symbols:format-list-numbered-rounded',
    group: () => $t('wysiwyg.lists'),
    execute: ({ editor }) => {
      editor.chain().focus().toggleOrderedList().run()
    },
  },
  {
    id: 'taskList',
    label: () => $t('wysiwyg.taskList'),
    icon: 'i-tabler:checkbox',
    group: () => $t('wysiwyg.lists'),
    execute: ({ editor }) => {
      editor.chain().focus().toggleTaskList().run()
    },
  },

  // Blocks
  {
    id: 'details',
    label: () => $t('wysiwyg.details'),
    icon: 'i-pajamas:details-block',
    group: () => $t('wysiwyg.blocks'),
    execute: ({ editor }) => {
      if (editor.isActive('details')) {
        editor.chain().focus().unsetDetails().run()
      } else {
        editor.chain().focus().setDetails().run()
      }
    },
  },
  {
    id: 'link',
    label: () => $t('wysiwyg.link'),
    icon: 'i-ph:link',
    group: () => $t('wysiwyg.blocks'),
    execute: () => {
      // Link insertion requires dialog interaction
      // This is a placeholder - actual link handling is done via WysiwygCommandsLink component
    },
  },
  {
    id: 'file',
    label: () => $t('wysiwyg.file'),
    icon: 'i-material-symbols:attachment',
    group: () => $t('wysiwyg.blocks'),
    execute: () => {
      // File insertion requires dialog interaction, triggering via menu click
      // This is a placeholder - actual file handling is done via WysiwygCommandsFile component
    },
  },
  {
    id: 'image',
    label: () => $t('wysiwyg.image'),
    icon: 'i-ion:image-outline',
    group: () => $t('wysiwyg.blocks'),
    execute: () => {
      // Image insertion requires dialog interaction, triggering via menu click
      // This is a placeholder - actual image handling is done via WysiwygCommandsImage component
    },
  },
] as IWysiwygCommand[]
