import Image from '@tiptap/extension-image'
import type { ImageOptions } from '@tiptap/extension-image'

// Types
import type { IWysiwygProps } from '../types/wysiwyg-props.type'

export function image(options?: IWysiwygProps['image']) {
  const _options = typeof options === 'boolean' ? {} : options

  return Image.configure({
    ..._options,
    allowBase64: true,
    resize: {
      enabled: true,
    },
  })
}
