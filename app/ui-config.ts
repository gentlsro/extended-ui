// @unocss-include

import type { IKanbanProps } from './types/kanban-props.type'
import type { IWysiwygProps } from './types/wysiwyg-props.type'
import type { IWysiwygSinkProps } from './types/wysiwyg-sink-props.type'

type IConfigItem<T> = {
  props: Partial<T>
  merge?: Array<keyof T>
}

export default extendUIConfig({
  kanban: {
    props: {
      columnKey: 'id',
      itemKey: 'id',
      mapKeyOrFnc: 'columnId',
      positionKey: 'position',
      positionGap: 1000,
      columnConfiguration: {
        animationMaxItems: 100,
        sortableOptions: {
          animation: 150,
          swapThreshold: 0.75,
          ghostClass: 'ghost',
          dragClass: 'drag',
        },
        ui: {
          containerClass: 'border-1 border-truegray-500/20 bg-white dark:bg-dark-900 hover:(border-dashed border-truegray-500/70)',
          contentClass: 'rounded-custom p-y-1',
          itemClass: () => 'cursor-default kanban-item',
        },
      },
      containerProps: {
        ui: {
          containerClass: 'flex gap-1',
          contentClass: 'flex gap-1',
          itemClass: () => 'min-w-80 max-w-80 rounded-custom',
        },
      },
      selectionConfig: { enabled: true },
      columnsConfig: { reorderable: true },
    },
    merge: ['selectionConfig', 'columnsConfig', 'columnConfiguration', 'containerProps'],
  } satisfies IConfigItem<IKanbanProps>,

  wysiwyg: {
    props: {
      contentType: 'markdown',
      image: true,
      allowFiles: true,
      commandBtnProps: {
        size: 'xm',
        class: 'color-ca bg-white/90 dark:bg-black/90',
        noBold: true,
        noUppercase: true,
        noDim: false,
      },
      modifiers: {
        uploadFilesImmediately: true,
        preferInlineImage: true,
      },
      ui: {
        commandBtnClass: ({ defaults }) => defaults.all,
        containerClass: ({ defaults }) => defaults.all,
        contentClass: ({ defaults }) => defaults.all,
        mentionClass: ({ defaults }) => defaults.all,
      },
    },
    merge: ['ui'],
  } satisfies IConfigItem<IWysiwygProps>,

  wysiwygSink: {
    props: {
      enabled: true,
      alwaysVisible: true,
      floating: true,
      placement: 'bottom',
      ui: {
        containerClass: ({ defaults }) => defaults.all,
        contentClass: ({ defaults }) => defaults.all,
      },
    },
    merge: ['ui'],
  } satisfies IConfigItem<IWysiwygSinkProps>,
})
