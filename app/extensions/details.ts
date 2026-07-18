import { Details, DetailsContent, DetailsSummary } from '@tiptap/extension-details'
import type { DetailsContentOptions, DetailsOptions, DetailsSummaryOptions } from '@tiptap/extension-details'

export function details(options?: {
  detailsOptions?: DetailsOptions
  detailsContentOptions?: DetailsContentOptions
  detailsSummaryOptions?: DetailsSummaryOptions
}) {
  return [
    Details.configure({
      persist: true,
      HTMLAttributes: { class: 'details' },

      ...options?.detailsOptions,
    }),
    DetailsContent.configure({
      HTMLAttributes: { class: 'details-content' },

      ...options?.detailsContentOptions,
    }),
    DetailsSummary.configure({
      HTMLAttributes: { class: 'details-summary' },

      ...options?.detailsSummaryOptions,
    }),
  ]
}
