import { extendUIConfig } from '#layers/ui/app/utils/extend-ui-config'
import type { IKanbanProps } from './types/kanban-props.type'
import type { IWysiwygProps } from './types/wysiwyg-props.type'
import type { IWysiwygSinkProps } from './types/wysiwyg-sink-props.type'

declare module '#layers/ui/app/types/ui-config.type' {
  // eslint-disable-next-line ts/consistent-type-definitions
  interface UIComponentRegistry {
    kanban: IKanbanProps
    wysiwyg: IWysiwygProps
    wysiwygSink: IWysiwygSinkProps
  }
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
          containerClass: 'border border-line bg-surface-muted',
          contentClass: 'rounded-custom pb-1',
          itemClass: () => 'cursor-default kanban-item',
        },
      },
      containerProps: {
        ui: {
          containerClass: 'flex gap-3',
          contentClass: 'flex gap-3',
          itemClass: () => 'min-w-72 max-w-72 rounded-custom',
        },
      },
      selectionConfig: { enabled: true },
      columnsConfig: { reorderable: true },
    },
    merge: [
      'selectionConfig',
      'columnsConfig',
      'columnConfiguration',
      'containerProps',
    ],
  },

  wysiwyg: {
    props: {
      contentType: 'markdown',
      image: true,
      allowFiles: true,
      commandBtnProps: {
        size: 'xm',
        class: 'text-muted',
        disableStyle: 'flat',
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
  },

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
  },
})
