import { Placeholder } from '@tiptap/extension-placeholder'
import type { PlaceholderOptions } from '@tiptap/extension-placeholder'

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
    // `true` reads whether the document is empty before the change that empties it, so a cleared editor stayed blank.
    // The placeholder only shows in an empty document, which has no nested blocks to include
    includeChildren: false,
  })
}
