import type { JSONContent } from '@tiptap/core'

// Constants
import { INLINE_RICH_TEXT_STYLES } from './wysiwyg-inline-rich-text'

export type IInlineRichMark = 'bold' | 'italic' | 'underline' | 'strike'
export type IInlineRichStyle = typeof INLINE_RICH_TEXT_STYLES[number]['attr']

export type IInlineRichStyleValue = {
  /** The value every run has; `null` when unset (the block's) or mixed */
  value: string | null
  isMixed: boolean
  /** Each distinct value, `null` for the block's, in order of appearance */
  values: Array<string | null>
}

export type IInlineRichSelectionFormat = {
  marks: Record<IInlineRichMark, boolean | 'mixed'>
  styles: Record<IInlineRichStyle, IInlineRichStyleValue>
}

export const INLINE_RICH_MARKS: IInlineRichMark[] = ['bold', 'italic', 'underline', 'strike']

/**
 * The formatting of the inline nodes a selection covers (text runs and reference chips; line breaks carry none):
 * a mark is on when every run has it, mixed when some do; a text style has one value or is mixed. Kept free of DOM.
 */
export function getInlineRichSelectionFormat(nodes: JSONContent[]): IInlineRichSelectionFormat {
  const runs = nodes.filter(node => node.type !== 'hardBreak')

  const marks = Object.fromEntries(INLINE_RICH_MARKS.map(mark => {
    const count = runs.filter(run => run.marks?.some(runMark => runMark.type === mark)).length

    return [mark, count === 0 ? false : count === runs.length ? true : 'mixed']
  })) as IInlineRichSelectionFormat['marks']

  const styles = Object.fromEntries(INLINE_RICH_TEXT_STYLES.map(({ attr }) => {
    const values = [...new Set(runs.map(run => {
      return (run.marks?.find(mark => mark.type === 'textStyle')?.attrs?.[attr] as string | null | undefined) || null
    }))]

    return [attr, { value: values.length === 1 ? values[0]! : null, isMixed: values.length > 1, values }]
  })) as IInlineRichSelectionFormat['styles']

  return { marks, styles }
}
