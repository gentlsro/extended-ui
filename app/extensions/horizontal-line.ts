import { mergeAttributes } from '@tiptap/vue-3'
import HorizontalRule from '@tiptap/extension-horizontal-rule'
import type { HorizontalRuleOptions } from '@tiptap/extension-horizontal-rule'

export function horizontalLine(options?: HorizontalRuleOptions) {
  return HorizontalRule
    .configure(options)
    .extend({
      renderHTML() {
        return [
          'div',
          mergeAttributes(this.options.HTMLAttributes, { 'data-type': this.name }),
          ['hr'],
        ]
      },
    })
}
