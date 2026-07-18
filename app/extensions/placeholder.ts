import { Placeholder } from '@tiptap/extension-placeholder'
import type { PlaceholderOptions } from '@tiptap/extension-placeholder'

// Types
import type { IWysiwygProps } from '../types/wysiwyg-props.type'

export function placeholder(options?: IWysiwygProps['placeholder']) {
  const _options = typeof options === 'string'
    ? { placeholder: options }
    : options

  const { mode: _, ...rest } = _options || {}

  return Placeholder.configure({
    ...rest,
    showOnlyCurrent: true,
    showOnlyWhenEditable: false,
    includeChildren: true,
  })
}
